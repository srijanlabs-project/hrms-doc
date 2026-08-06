import { Injectable } from "@nestjs/common";
import { financialYearMonths, financialYearOf } from "../calc/financial-year";
import { isValidPan, isValidTan } from "../calc/pan-tan-validator";
import { financialQuarterOf } from "../calc/quarter";
import { round2 } from "../calc/payroll-calculator";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { IdentityFinanceRepository } from "../../people/identity-finance/identity-finance.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { StatutoryComplianceRepository } from "../../compliance/statutory-compliance.repository";
import { PayrollRunRepository } from "../run/payroll-run.repository";

const QUARTER_LABELS = ["Q1 (Apr-Jun)", "Q2 (Jul-Sep)", "Q3 (Oct-Dec)", "Q4 (Jan-Mar)"] as const;

/**
 * "Form 24Q quarterly TDS summary + YTD contribution report" and "PAN/TAN
 * validation & filing readiness" catalog gap closures — read-only reports
 * over existing approved payroll results and TaxProfile/BankAccount/
 * InvestmentDeclaration data. No real TRACES/Form-24Q e-filing integration —
 * this produces the summary figures a filer would transcribe, same
 * disclaimer as Form16Service.
 */
@Injectable()
export class TaxReportService {
  constructor(
    private readonly payrollRunRepository: PayrollRunRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly statutoryComplianceRepository: StatutoryComplianceRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async getForm24QSummary(financialYear: string) {
    const { tenantId } = this.requireAuthenticated();
    const months = financialYearMonths(financialYear);
    const results = await this.payrollRunRepository.findApprovedForTenantAndMonths(tenantId, months);

    const quarterTotals = [0, 0, 0, 0];
    let ytdTds = 0;
    const byEmployee = new Map<string, { employeeCode: string; legalName: string; ytdTds: number }>();

    for (const r of results) {
      const quarter = financialQuarterOf(r.payrollRun.periodMonth);
      const tds = r.tds ?? 0;
      quarterTotals[quarter - 1] = round2(quarterTotals[quarter - 1] + tds);
      ytdTds = round2(ytdTds + tds);
      const existing = byEmployee.get(r.employeeId) ?? { employeeCode: r.employee.employeeCode, legalName: r.employee.legalName, ytdTds: 0 };
      existing.ytdTds = round2(existing.ytdTds + tds);
      byEmployee.set(r.employeeId, existing);
    }

    return {
      financialYear,
      quarters: QUARTER_LABELS.map((label, i) => ({ label, totalTds: quarterTotals[i] })),
      ytdTotalTds: ytdTds,
      byEmployee: Array.from(byEmployee.entries()).map(([employeeId, v]) => ({ employeeId, ...v })),
    };
  }

  /** No catalog row exists for a real NSDL/e-filing lookup — pure format validation plus a punch-list of what's missing before Form 16 generation can run cleanly for every employee. */
  async getFilingReadiness() {
    const { tenantId } = this.requireAuthenticated();
    const [settings, activeEmployees] = await Promise.all([
      this.statutoryComplianceRepository.find(tenantId),
      this.employeeRepository.findActive(tenantId),
    ]);
    const employeeIds = activeEmployees.map((e) => e.id);
    const financialYear = financialYearOf(new Date());

    const [taxProfiles, bankAccounts, declarations] = await Promise.all([
      this.identityFinanceRepository.findTaxProfilesForEmployeeIds(tenantId, employeeIds),
      this.identityFinanceRepository.findPrimaryForEmployeeIds(tenantId, employeeIds),
      this.identityFinanceRepository.findInvestmentDeclarationsForFyBatch(tenantId, employeeIds, financialYear),
    ]);
    const taxProfileByEmployeeId = new Map(taxProfiles.map((t) => [t.employeeId, t]));
    const bankAccountEmployeeIds = new Set(bankAccounts.map((b) => b.employeeId));
    const declarationEmployeeIds = new Set(declarations.map((d) => d.employeeId));

    const employees = activeEmployees.map((e) => {
      const taxProfile = taxProfileByEmployeeId.get(e.id);
      return {
        employeeId: e.id,
        employeeCode: e.employeeCode,
        legalName: e.legalName,
        hasValidPan: isValidPan(taxProfile?.panNumber),
        hasPrimaryBankAccount: bankAccountEmployeeIds.has(e.id),
        hasInvestmentDeclaration: declarationEmployeeIds.has(e.id),
      };
    });

    return {
      financialYear,
      tenantTanValid: isValidTan(settings?.tanNumber),
      employees,
      readyCount: employees.filter((e) => e.hasValidPan && e.hasPrimaryBankAccount && e.hasInvestmentDeclaration).length,
      totalCount: employees.length,
    };
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
