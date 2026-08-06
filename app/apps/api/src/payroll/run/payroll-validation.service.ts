import { Injectable } from "@nestjs/common";
import { IdentityFinanceRepository } from "../../people/identity-finance/identity-finance.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { PayrollRunRepository } from "./payroll-run.repository";

export interface PayrollValidationIssue {
  employeeId: string;
  employeeName: string;
  issueType: "NegativeOrZeroNetPay" | "ExistingException" | "GrossPayOutlier" | "DuplicateBankAccount";
  message: string;
}

/**
 * "Payroll validation" catalog gap closure — an automated
 * validation/exception report, mirroring the existing expense
 * policy-violation workbench's shape. Live-computed over an existing run's
 * results, never persisted (same discipline as the rest of this build's
 * analytics/report surfaces). Surfaced before approval — advisory only,
 * approve()/close() are untouched.
 */
@Injectable()
export class PayrollValidationService {
  constructor(
    private readonly repository: PayrollRunRepository,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async validateRun(runId: string): Promise<PayrollValidationIssue[]> {
    const { tenantId } = this.requireAuthenticated();
    const run = await this.repository.findById(tenantId, runId);
    if (!run) {
      throw new NotFoundAppError("OBJ-PAYROLL-RUN", "Payroll run not found.");
    }

    const issues: PayrollValidationIssue[] = [];
    const grossValues = run.results.map((r) => r.grossEarnings ?? 0).filter((v) => v > 0);
    const medianGross = grossValues.length ? [...grossValues].sort((a, b) => a - b)[Math.floor(grossValues.length / 2)] : 0;

    for (const result of run.results) {
      const employeeName = result.employee.legalName;
      if (result.netPay != null && result.netPay <= 0) {
        issues.push({
          employeeId: result.employeeId,
          employeeName,
          issueType: "NegativeOrZeroNetPay",
          message: `Net pay is ₹${result.netPay} — likely deductions exceeding gross earnings.`,
        });
      }
      if (result.hasException && result.exceptionNote) {
        issues.push({ employeeId: result.employeeId, employeeName, issueType: "ExistingException", message: result.exceptionNote });
      }
      if (medianGross > 0 && result.grossEarnings != null && result.grossEarnings > medianGross * 2.5) {
        issues.push({
          employeeId: result.employeeId,
          employeeName,
          issueType: "GrossPayOutlier",
          message: `Gross earnings ₹${result.grossEarnings.toLocaleString("en-IN")} is more than 2.5x this run's median (₹${medianGross.toLocaleString("en-IN")}) — worth a second look.`,
        });
      }
    }

    const bankAccounts = await this.identityFinanceRepository.findPrimaryForEmployeeIds(
      tenantId,
      run.results.map((r) => r.employeeId),
    );
    const byAccountNumber = new Map<string, string[]>();
    for (const account of bankAccounts) {
      const existing = byAccountNumber.get(account.accountNumber) ?? [];
      existing.push(account.employeeId);
      byAccountNumber.set(account.accountNumber, existing);
    }
    for (const [, employeeIds] of byAccountNumber) {
      if (employeeIds.length < 2) continue;
      for (const employeeId of employeeIds) {
        const employeeName = run.results.find((r) => r.employeeId === employeeId)?.employee.legalName ?? employeeId;
        issues.push({
          employeeId,
          employeeName,
          issueType: "DuplicateBankAccount",
          message: `This employee's primary bank account number is shared with ${employeeIds.length - 1} other employee(s) in this run — possible data-entry error.`,
        });
      }
    }

    return issues;
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
