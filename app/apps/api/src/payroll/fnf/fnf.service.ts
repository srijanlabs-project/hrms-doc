import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { LeaveBalanceService } from "../../leave/balance/leave-balance.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { IdentityFinanceRepository } from "../../people/identity-finance/identity-finance.repository";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { numberToIndianWords } from "../../platform/pdf/number-to-words";
import { PdfService } from "../../platform/pdf/pdf.service";
import type { AmountRow, FnfStatementPdfData, GrossExemptTaxableRow } from "../../platform/pdf/pdf.types";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { ArrearService } from "../arrear/arrear.service";
import { computeAnnualTaxWorksheet } from "../calc/annual-tax-worksheet";
import { financialYearMonths, financialYearOf } from "../calc/financial-year";
import { computeHraExemptionMonthly } from "../calc/hra-exemption";
import { computeLeaveEncashmentExemption } from "../calc/leave-encashment-exemption";
import { computeLtaExemption } from "../calc/lta-exemption";
import { computeGrossToNet, round2 } from "../calc/payroll-calculator";
import { CompensationRepository } from "../compensation/compensation.repository";
import { PayComponentRepository } from "../pay-component/pay-component.repository";
import { PayComponentService } from "../pay-component/pay-component.service";
import { PriorEmploymentIncomeRepository } from "../prior-employment/prior-employment-income.repository";
import { PayrollRunRepository } from "../run/payroll-run.repository";
import type { CreateFnfCaseDto } from "./dto/create-fnf-case.dto";
import { FnfRepository } from "./fnf.repository";

/** Payment of Gratuity Act 1972 (as amended 2019): gratuity is exempt up to this lifetime ceiling; any excess is taxable. */
const GRATUITY_EXEMPTION_CEILING = 2_000_000;

const MONTH_SHORT_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function computeGratuityExemption(gratuityAmount: number): { exempt: number; taxable: number } {
  const exempt = Math.min(gratuityAmount, GRATUITY_EXEMPTION_CEILING);
  return { exempt, taxable: round2(gratuityAmount - exempt) };
}

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-FNF-001",
    code: "FNF-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-FNF-CASE",
    details: { currentState },
  });
}

/** Days encashed per day-rate — monthlyBasic / 30, a common flat convention. Real policy may vary by state/contract. */
const DAYS_PER_MONTH_FOR_ENCASHMENT = 30;

/** Payment of Gratuity Act 1972: eligible only once actual service reaches 5 full years. */
const GRATUITY_MIN_SERVICE_MONTHS = 60;

/** Gratuity formula divisor and per-year multiple: (basic x 15 x years) / 26. */
const GRATUITY_DAYS_PER_YEAR = 15;
const GRATUITY_MONTH_DIVISOR = 26;

/**
 * Whole years of service for the gratuity formula, rounding a final part-year
 * up to a full year once it passes 6 months — the convention used under the
 * Payment of Gratuity Act 1972.
 */
function gratuityYearsOfService(joiningDate: Date, exitDate: Date): { years: number; totalMonths: number } {
  const totalMonths =
    (exitDate.getUTCFullYear() - joiningDate.getUTCFullYear()) * 12 +
    (exitDate.getUTCMonth() - joiningDate.getUTCMonth()) -
    (exitDate.getUTCDate() < joiningDate.getUTCDate() ? 1 : 0);
  const years = Math.floor(totalMonths / 12);
  const remainderMonths = totalMonths - years * 12;
  return { years: remainderMonths >= 6 ? years + 1 : years, totalMonths };
}

/**
 * v1 slice of docs/08-submodule-specifications/09-payroll/07-full-and-final-settlement.md.
 * Five components: final-month gross-to-net (same calculator regular
 * payroll uses), unused Annual-leave encashment (via LeaveBalanceService's
 * existing formula), any still-Pending ArrearEntry rows for the employee,
 * statutory gratuity (Payment of Gratuity Act 1972 formula, only once
 * service crosses 5 years), and notice-pay recovery for an admin-entered
 * notice-period shortfall. No asset-damage recoveries/waivers (no billing
 * module exists to source them from), no payment-channel integration.
 */
@Injectable()
export class FnfService {
  constructor(
    private readonly repository: FnfRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly compensationRepository: CompensationRepository,
    private readonly payComponentRepository: PayComponentRepository,
    private readonly payComponentService: PayComponentService,
    private readonly leaveBalanceService: LeaveBalanceService,
    private readonly arrearService: ArrearService,
    private readonly requestContext: RequestContextService,
    private readonly authRepository: AuthRepository,
    private readonly audit: AuditService,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly priorEmploymentIncomeRepository: PriorEmploymentIncomeRepository,
    private readonly payrollRunRepository: PayrollRunRepository,
    private readonly pdfService: PdfService,
    private readonly prisma: PrismaService,
  ) {}

  async createFromExit(employeeId: string, dto?: Pick<CreateFnfCaseDto, "noticePeriodShortfallDays" | "exGratiaAmount" | "ltaAmount">) {
    const { tenantId } = this.requireAuthenticated();

    const employee = await this.employeeRepository.findById(tenantId, employeeId);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }
    if (employee.status !== "Separated" || !employee.lastWorkingDay) {
      throw new ValidationAppError([
        { field: "employeeId", code: "NOT_EXITED", message: "Employee must be Separated with a last working day recorded." },
      ]);
    }
    const existing = await this.repository.findByEmployeeId(tenantId, employeeId);
    if (existing) {
      throw stateConflict("A full-and-final case already exists for this employee.", existing.status);
    }

    const compensation = await this.compensationRepository.findCurrent(tenantId, employeeId);
    if (!compensation) {
      throw new ValidationAppError([{ field: "employeeId", code: "NO_COMPENSATION", message: "Employee has no compensation record on file." }]);
    }

    const exitDate = employee.lastWorkingDay;
    const daysInExitMonth = new Date(Date.UTC(exitDate.getUTCFullYear(), exitDate.getUTCMonth() + 1, 0)).getUTCDate();
    const payableDays = exitDate.getUTCDate();

    const assignments = await this.payComponentRepository.findForEmployee(tenantId, employeeId);
    const activeAssignments = assignments.filter((a) => a.isActive && a.payComponent.isActive);
    const proratedBasic = round2((compensation.monthlyBasic * payableDays) / daysInExitMonth);
    const { earnings: componentEarnings, deductions: componentDeductions } = this.payComponentService.computeTotals(
      activeAssignments,
      proratedBasic,
    );

    const finalMonthCalc = computeGrossToNet({
      monthlyBasic: compensation.monthlyBasic,
      payableDays,
      totalWorkingDays: daysInExitMonth,
      componentEarnings,
      componentDeductions,
    });

    const availableAnnualDays = await this.leaveBalanceService.getAvailable(tenantId, employee, "Annual");
    const leaveEncashment = round2((compensation.monthlyBasic / DAYS_PER_MONTH_FOR_ENCASHMENT) * availableAnnualDays);
    const { exempt: leaveEncashmentExempt, taxable: leaveEncashmentTaxable } = computeLeaveEncashmentExemption(
      leaveEncashment,
      compensation.monthlyBasic,
    );

    const arrearsIncluded = await this.arrearService.settleForEmployee(tenantId, employeeId);

    let gratuityAmount = 0;
    if (employee.joiningDate) {
      const { years, totalMonths } = gratuityYearsOfService(employee.joiningDate, exitDate);
      if (totalMonths >= GRATUITY_MIN_SERVICE_MONTHS) {
        gratuityAmount = round2((compensation.monthlyBasic * GRATUITY_DAYS_PER_YEAR * years) / GRATUITY_MONTH_DIVISOR);
      }
    }

    const noticePayRecovery = round2(((dto?.noticePeriodShortfallDays ?? 0) / DAYS_PER_MONTH_FOR_ENCASHMENT) * compensation.monthlyBasic);
    const exGratiaAmount = round2(dto?.exGratiaAmount ?? 0);
    const ltaAmount = round2(dto?.ltaAmount ?? 0);
    const netPayable = round2(
      finalMonthCalc.netPay + leaveEncashment + arrearsIncluded + gratuityAmount + exGratiaAmount + ltaAmount - noticePayRecovery,
    );

    const fnfCase = await this.repository.create(tenantId, {
      employeeId,
      exitDate,
      finalMonthNetPay: finalMonthCalc.netPay,
      leaveEncashment,
      leaveEncashmentExempt,
      leaveEncashmentTaxable,
      arrearsIncluded,
      gratuityAmount,
      noticePayRecovery,
      exGratiaAmount,
      ltaAmount,
      netPayable,
    });

    await this.audit.record({
      entityType: "FnfCase",
      entityId: fnfCase.id,
      action: "FnfCase.calculate",
      after: {
        finalMonthNetPay: finalMonthCalc.netPay,
        leaveEncashment,
        leaveEncashmentExempt,
        leaveEncashmentTaxable,
        arrearsIncluded,
        gratuityAmount,
        noticePayRecovery,
        exGratiaAmount,
        ltaAmount,
        netPayable,
      },
    });

    return fnfCase;
  }

  async listAll() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.listAll(tenantId);
  }

  async getById(id: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.findOrThrow(tenantId, id);
  }

  async approve(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const fnfCase = await this.findOrThrow(tenantId, id);
    // Nobody decides on their own record — not even HR.
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, fnfCase.employeeId);
    if (fnfCase.status !== "Draft") {
      throw stateConflict("Only a Draft case can be approved.", fnfCase.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Approved", approvedByUserId: userId, approvedAt: new Date() });
  }

  async release(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const fnfCase = await this.findOrThrow(tenantId, id);
    // Nobody decides on their own record — not even HR.
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, fnfCase.employeeId);
    if (fnfCase.status !== "Approved") {
      throw stateConflict("Only an Approved case can be released.", fnfCase.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Released", releasedAt: new Date() });
  }

  /** "F&F statement PDF" gap closure — assembles every field a real F&F statement needs (tax worksheet, month-by-month HRA/TDS tables), then renders it via PdfService. */
  async getStatementPdf(id: string): Promise<Buffer> {
    const { tenantId } = this.requireAuthenticated();
    const fnfCase = await this.findOrThrow(tenantId, id);
    const financialYear = financialYearOf(fnfCase.exitDate);
    const months = financialYearMonths(financialYear);

    const [employee, taxProfile, bankAccounts, declaration, priorIncome, tenant, fyResults, compensation] = await Promise.all([
      this.prisma.withTenant(tenantId, (tx) =>
        tx.employee.findFirst({
          where: { id: fnfCase.employeeId, tenantId },
          include: { department: true, designation: true, grade: true, financialCenter: true },
        }),
      ),
      this.identityFinanceRepository.findTaxProfile(tenantId, fnfCase.employeeId),
      this.identityFinanceRepository.findBankAccounts(tenantId, fnfCase.employeeId),
      this.identityFinanceRepository.findInvestmentDeclarationForFy(tenantId, fnfCase.employeeId, financialYear),
      this.priorEmploymentIncomeRepository.findForEmployeeAndFy(tenantId, fnfCase.employeeId, financialYear),
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.payrollRunRepository.findApprovedResultsForEmployee(tenantId, fnfCase.employeeId),
      this.compensationRepository.findCurrent(tenantId, fnfCase.employeeId),
    ]);
    if (!employee) {
      throw new NotFoundAppError("OBJ-EMPLOYEE", "Employee not found.");
    }

    const resultsByMonth = new Map(fyResults.filter((r) => months.some((m) => m.year === r.payrollRun.periodYear && m.month === r.payrollRun.periodMonth)).map((r) => [`${r.payrollRun.periodYear}-${r.payrollRun.periodMonth}`, r]));
    const primaryBank = bankAccounts.find((b) => b.isPrimary) ?? bankAccounts[0];
    const taxRegime: "Old" | "New" = taxProfile?.taxRegime === "Old" ? "Old" : "New";

    const { exempt: gratuityExempt, taxable: gratuityTaxable } = computeGratuityExemption(fnfCase.gratuityAmount);
    const ltaExempt = declaration?.ltaClaimedAmount ? computeLtaExemption(declaration.ltaClaimedAmount, fnfCase.ltaAmount) : 0;
    const ltaTaxable = round2(fnfCase.ltaAmount - ltaExempt);

    const earnings: AmountRow[] = [
      { label: "Final Month Net Pay", amount: fnfCase.finalMonthNetPay },
      ...(fnfCase.arrearsIncluded > 0 ? [{ label: "Arrears", amount: fnfCase.arrearsIncluded }] : []),
      ...(fnfCase.exGratiaAmount > 0 ? [{ label: "ExGratia", amount: fnfCase.exGratiaAmount }] : []),
      { label: "Leave Encashment Allowance", amount: fnfCase.leaveEncashment },
      ...(fnfCase.gratuityAmount > 0 ? [{ label: "Gratuity Payment", amount: fnfCase.gratuityAmount }] : []),
      ...(fnfCase.ltaAmount > 0 ? [{ label: "Leave Travel Allowance", amount: fnfCase.ltaAmount }] : []),
    ];
    const deductions: AmountRow[] = fnfCase.noticePayRecovery > 0 ? [{ label: "Notice Pay Recovery", amount: fnfCase.noticePayRecovery }] : [];
    const grossEarnings = round2(earnings.reduce((sum, e) => sum + e.amount, 0));
    const totalDeductions = round2(deductions.reduce((sum, d) => sum + d.amount, 0));

    const grossExemptTaxableRows: GrossExemptTaxableRow[] = [
      ...(fnfCase.exGratiaAmount > 0 ? [{ label: "ExGratia", gross: fnfCase.exGratiaAmount, exempt: 0, taxable: fnfCase.exGratiaAmount }] : []),
      { label: "Leave Encashment Allowance", gross: fnfCase.leaveEncashment, exempt: fnfCase.leaveEncashmentExempt, taxable: fnfCase.leaveEncashmentTaxable },
      ...(fnfCase.gratuityAmount > 0 ? [{ label: "Gratuity Payment", gross: fnfCase.gratuityAmount, exempt: gratuityExempt, taxable: gratuityTaxable }] : []),
      ...(fnfCase.ltaAmount > 0 ? [{ label: "Leave Travel Allowance", gross: fnfCase.ltaAmount, exempt: ltaExempt, taxable: ltaTaxable }] : []),
    ];

    const taxableEarningsThisEmployer = round2(
      fnfCase.exGratiaAmount + fnfCase.leaveEncashmentTaxable + gratuityTaxable + ltaTaxable + fnfCase.arrearsIncluded,
    );
    const tdsDeductedTillDateThisEmployer = round2(fyResults.reduce((sum, r) => sum + (r.tds ?? 0), 0));

    const taxWorksheet = computeAnnualTaxWorksheet({
      taxRegime,
      taxableEarningsThisEmployer,
      chapter6ADeclaration: declaration,
      priorEmployerGrossSalary: priorIncome?.grossSalary,
      priorEmployerTdsDeducted: priorIncome?.tdsDeducted,
      tdsDeductedTillDateThisEmployer,
    });

    const monthLabels = months.map((m) => MONTH_SHORT_NAMES[m.month - 1]);
    const hraMonths = months.map((m) => {
      const result = resultsByMonth.get(`${m.year}-${m.month}`);
      return {
        periodYear: m.year,
        periodMonth: m.month,
        basic: result?.basic ?? 0,
        hraReceived: result?.hra ?? 0,
        rentPaid: declaration?.rentPaidMonthly ?? 0,
        isMetroCity: declaration?.isMetroCity ?? false,
      };
    });
    const hraComputed = computeHraExemptionMonthly(hraMonths);
    const hraTable = [
      { label: "Basic Salary", values: hraMonths.map((m) => m.basic), total: round2(hraMonths.reduce((sum, m) => sum + m.basic, 0)) },
      { label: "HRA Received", values: hraMonths.map((m) => m.hraReceived), total: round2(hraMonths.reduce((sum, m) => sum + m.hraReceived, 0)) },
      { label: "Rent Paid", values: hraMonths.map((m) => m.rentPaid), total: round2(hraMonths.reduce((sum, m) => sum + m.rentPaid, 0)) },
      { label: "HRA Exemption", values: hraComputed.rows.map((r) => r.exemption), total: hraComputed.total },
    ];
    const tdsRow = {
      label: "TDS Deducted",
      values: months.map((m) => resultsByMonth.get(`${m.year}-${m.month}`)?.tds ?? null),
      total: tdsDeductedTillDateThisEmployer,
    };

    const data: FnfStatementPdfData = {
      companyName: tenant?.name ?? "—",
      employeeCode: employee.employeeCode,
      employeeName: employee.legalName,
      department: employee.department?.name,
      designation: employee.designation?.title,
      band: employee.grade?.band ?? employee.grade?.name,
      costCenter: employee.financialCenter?.code,
      dob: employee.dateOfBirth ? employee.dateOfBirth.toISOString().slice(0, 10) : undefined,
      doj: employee.joiningDate ? employee.joiningDate.toISOString().slice(0, 10) : undefined,
      exitDate: fnfCase.exitDate.toISOString().slice(0, 10),
      pan: taxProfile?.panNumber ?? undefined,
      uan: taxProfile?.uan ?? undefined,
      bankName: primaryBank?.bankName,
      bankAccountNumber: primaryBank?.accountNumber,
      ifscCode: primaryBank?.ifscCode ?? undefined,
      leaveEncashmentDays: compensation && compensation.monthlyBasic > 0 ? round2((fnfCase.leaveEncashment / compensation.monthlyBasic) * DAYS_PER_MONTH_FOR_ENCASHMENT) : 0,
      earnings,
      deductions,
      grossEarnings,
      totalDeductions,
      netPayable: fnfCase.netPayable,
      netPayableInWords: numberToIndianWords(fnfCase.netPayable),
      taxRegime,
      taxWorksheet,
      grossExemptTaxableRows,
      monthLabels,
      hraTable,
      tdsRow,
    };

    return this.pdfService.generateFnfStatementPdf(data);
  }

  private async findOrThrow(tenantId: string, id: string) {
    const fnfCase = await this.repository.findById(tenantId, id);
    if (!fnfCase) {
      throw new NotFoundAppError("OBJ-FNF-CASE", "Full-and-final case not found.");
    }
    return fnfCase;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
