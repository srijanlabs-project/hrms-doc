import { Injectable } from "@nestjs/common";
import { computeChapter6ADeductions } from "../calc/chapter-vi-a";
import { computeHraExemption } from "../calc/hra-exemption";
import { financialYearMonths, financialYearOf } from "../calc/financial-year";
import { computeLtaExemption } from "../calc/lta-exemption";
import { STANDARD_DEDUCTION } from "../calc/payroll-calculator";
import { DocumentGenerationService } from "../../platform/document-generation/document-generation.service";
import { DocumentTemplateRepository } from "../../platform/document-generation/document-template.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, ValidationAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { IdentityFinanceRepository } from "../../people/identity-finance/identity-finance.repository";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { PayrollRunRepository } from "../run/payroll-run.repository";
import { PriorEmploymentIncomeRepository } from "../prior-employment/prior-employment-income.repository";

const FORM16_TEMPLATE_NAME = "Form 16";

const FORM16_BODY = `FORM 16 — Certificate of Tax Deducted at Source
Financial Year: {{financialYear}}

PART A
Employer: {{employerName}}
Employee: {{employeeName}} ({{employeeCode}})
PAN: {{panNumber}}
Period: April {{fyStartYear}} to March {{fyEndYear}}
{{priorEmployerLine}}
Total Tax Deducted and Deposited: Rs. {{totalTdsDeducted}}

PART B
Gross Salary: Rs. {{grossSalary}}
Less: HRA Exemption u/s 10(13A): Rs. {{hraExemption}}
Less: LTA Exemption u/s 10(5): Rs. {{ltaExemption}}
Less: Standard Deduction: Rs. {{standardDeduction}}
Less: Chapter VI-A Deductions (80C/80D/80G): Rs. {{chapter6ADeductions}}
Taxable Income (estimated): Rs. {{taxableIncome}}
Tax Regime: {{taxRegime}}

Generated: {{today}}
This is a system-generated estimate, not a statutory filing document.`;

/**
 * "Taxation: Form 16 generation" catalog gap closure — Part A (TDS summary)
 * + Part B (income/exemption breakdown), reusing the Document Generation
 * engine exactly like PayrollDocumentService's bank advice letter. All
 * figures are ESTIMATES computed from InvestmentDeclaration + payroll-run
 * results already deposited as tds — this does not integrate with any real
 * TRACES/Form-24Q filing pipeline (out of scope, no such infra exists here).
 */
@Injectable()
export class Form16Service {
  constructor(
    private readonly payrollRunRepository: PayrollRunRepository,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly priorEmploymentIncomeRepository: PriorEmploymentIncomeRepository,
    private readonly documentTemplates: DocumentTemplateRepository,
    private readonly documentGeneration: DocumentGenerationService,
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
    private readonly currentEmployee: CurrentEmployeeService,
  ) {}

  /** Ownership by construction: both self-service methods resolve the employee from the session, never from input. */
  async listMyYears() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const results = await this.payrollRunRepository.findApprovedResultsForEmployee(tenantId, employee.id);
    const counts = new Map<string, number>();
    for (const r of results) {
      const fy = financialYearOf(new Date(Date.UTC(r.payrollRun.periodYear, r.payrollRun.periodMonth - 1, 1)));
      counts.set(fy, (counts.get(fy) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([financialYear, months]) => ({ financialYear, months }));
  }

  async generateForMe(financialYear: string) {
    const { employee } = await this.currentEmployee.resolve();
    if (!/^\d{4}-\d{2}$/.test(financialYear)) {
      throw new ValidationAppError([{ field: "financialYear", code: "FORMAT", message: "Use a financial year like 2026-27." }]);
    }
    return this.generate(employee.id, financialYear);
  }

  async generate(employeeId: string, financialYear: string) {
    const { tenantId } = this.requireAuthenticated();
    const months = financialYearMonths(financialYear);
    const allResults = await this.payrollRunRepository.findApprovedResultsForEmployee(tenantId, employeeId);
    const fyResults = allResults.filter((r) =>
      months.some((m) => m.year === r.payrollRun.periodYear && m.month === r.payrollRun.periodMonth),
    );
    if (fyResults.length === 0) {
      throw new ValidationAppError([
        { field: "financialYear", code: "NO_PAYROLL_DATA", message: "No approved payroll results exist for this employee in this financial year." },
      ]);
    }

    const currentEmployerGross = fyResults.reduce((sum, r) => sum + (r.grossEarnings ?? 0), 0);
    const currentEmployerTds = fyResults.reduce((sum, r) => sum + (r.tds ?? 0), 0);
    const latest = fyResults[0];

    const [taxProfile, declaration, tenant, priorIncome] = await Promise.all([
      this.identityFinanceRepository.findTaxProfile(tenantId, employeeId),
      this.identityFinanceRepository.findInvestmentDeclarationForFy(tenantId, employeeId, financialYear),
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.priorEmploymentIncomeRepository.findForEmployeeAndFy(tenantId, employeeId, financialYear),
    ]);

    // "Form 12B aggregation for mid-year joiners" catalog gap closure — a
    // self-declared prior-employer income/TDS row (if one exists for this FY)
    // is added to this employer's own totals, same as a real Form 16 would
    // aggregate income across employers within one financial year.
    const grossSalary = currentEmployerGross + (priorIncome?.grossSalary ?? 0);
    const totalTdsDeducted = currentEmployerTds + (priorIncome?.tdsDeducted ?? 0);

    const hraExemption = declaration?.rentPaidMonthly
      ? computeHraExemption({
          basicMonthly: latest.basic ?? 0,
          hraReceivedMonthly: latest.hra ?? 0,
          rentPaidMonthly: declaration.rentPaidMonthly,
          isMetroCity: declaration.isMetroCity,
        })
      : 0;

    const chapter6ADeductions = computeChapter6ADeductions(declaration);

    // LTA received: read the LTA-coded CTC component from the latest run's
    // snapshot if this employee has CTC structuring; otherwise treat the
    // full claim as received (no component-level figure to cap it against).
    const ltaReceivedAnnual = Array.isArray(latest.componentBreakdown)
      ? ((latest.componentBreakdown as { code: string; amount: number }[]).find((c) => c.code === "LTA")?.amount ?? 0) * 12
      : (declaration?.ltaClaimedAmount ?? 0);
    const ltaExemption = declaration?.ltaClaimedAmount ? computeLtaExemption(declaration.ltaClaimedAmount, ltaReceivedAnnual) : 0;

    const taxableIncome = Math.max(0, grossSalary - hraExemption - ltaExemption - STANDARD_DEDUCTION - chapter6ADeductions);
    const [fyStartYear] = financialYear.split("-");

    const priorEmployerLine = priorIncome
      ? `Previous Employer: ${priorIncome.priorEmployerName} — Gross: Rs. ${priorIncome.grossSalary.toLocaleString("en-IN")}, TDS: Rs. ${priorIncome.tdsDeducted.toLocaleString("en-IN")}`
      : "";

    const template = await this.getOrCreateTemplate(tenantId);
    return this.documentGeneration.generate(employeeId, template.id, {
      financialYear,
      fyStartYear,
      fyEndYear: String(Number(fyStartYear) + 1),
      employerName: tenant?.name ?? "—",
      panNumber: taxProfile?.panNumber ?? "—",
      taxRegime: taxProfile?.taxRegime ?? "New",
      priorEmployerLine,
      grossSalary: grossSalary.toLocaleString("en-IN"),
      totalTdsDeducted: totalTdsDeducted.toLocaleString("en-IN"),
      hraExemption: hraExemption.toLocaleString("en-IN"),
      ltaExemption: ltaExemption.toLocaleString("en-IN"),
      standardDeduction: STANDARD_DEDUCTION.toLocaleString("en-IN"),
      chapter6ADeductions: chapter6ADeductions.toLocaleString("en-IN"),
      taxableIncome: taxableIncome.toLocaleString("en-IN"),
    });
  }

  private async getOrCreateTemplate(tenantId: string) {
    const existing = await this.documentTemplates.findByName(tenantId, FORM16_TEMPLATE_NAME);
    if (existing) return existing;
    return this.documentTemplates.create(tenantId, {
      name: FORM16_TEMPLATE_NAME,
      category: "Form16",
      bodyTemplate: FORM16_BODY,
    });
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
