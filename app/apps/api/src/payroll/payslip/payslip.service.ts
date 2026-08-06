import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { IdentityFinanceRepository } from "../../people/identity-finance/identity-finance.repository";
import { NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { PdfService } from "../../platform/pdf/pdf.service";
import type { AmountRow, LoanRow, PayslipPdfData } from "../../platform/pdf/pdf.types";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { AttendanceRepository } from "../../attendance/attendance.repository";
import { LoanAdvanceRepository } from "../loan-advance/loan-advance.repository";
import { PayrollRunRepository } from "../run/payroll-run.repository";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

@Injectable()
export class PayslipService {
  constructor(
    private readonly runRepository: PayrollRunRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly attendanceRepository: AttendanceRepository,
    private readonly loanAdvanceRepository: LoanAdvanceRepository,
    private readonly pdfService: PdfService,
    private readonly prisma: PrismaService,
  ) {}

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.runRepository.findApprovedResultsForEmployee(tenantId, employee.id);
  }

  async getMine(periodYear: number, periodMonth: number) {
    if (!Number.isInteger(periodYear) || !Number.isInteger(periodMonth) || periodMonth < 1 || periodMonth > 12) {
      throw new ValidationAppError([{ field: "period", code: "INVALID", message: "Invalid year/month." }]);
    }

    const { tenantId, employee } = await this.currentEmployee.resolve();
    const result = await this.runRepository.findApprovedResultForEmployee(tenantId, employee.id, periodYear, periodMonth);
    if (!result) {
      throw new NotFoundAppError("OBJ-PAYSLIP", "No approved payslip found for that period.");
    }
    return result;
  }

  /** "Payslip PDF" gap closure — assembles every field a real payslip needs, then renders it via PdfService. */
  async getMinePdf(periodYear: number, periodMonth: number): Promise<Buffer> {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const result = await this.getMine(periodYear, periodMonth);

    const [taxProfile, bankAccounts, tenant, loans] = await Promise.all([
      this.identityFinanceRepository.findTaxProfile(tenantId, employee.id),
      this.identityFinanceRepository.findBankAccounts(tenantId, employee.id),
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.loanAdvanceRepository.findForEmployee(tenantId, employee.id),
    ]);

    const daysInMonth = new Date(Date.UTC(periodYear, periodMonth, 0)).getUTCDate();
    const from = new Date(Date.UTC(periodYear, periodMonth - 1, 1));
    const to = new Date(Date.UTC(periodYear, periodMonth - 1, daysInMonth));
    const attendanceDays = await this.attendanceRepository.findForEmployeeRange(tenantId, employee.id, from, to);

    const primaryBank = bankAccounts.find((b) => b.isPrimary) ?? bankAccounts[0];

    const earnings: AmountRow[] = Array.isArray(result.componentBreakdown)
      ? (result.componentBreakdown as { code: string; amount: number }[]).map((c) => ({ label: c.code, amount: c.amount }))
      : [
          { label: "Basic", amount: result.basic ?? 0 },
          { label: "HRA", amount: result.hra ?? 0 },
          ...(result.specialAllowance ? [{ label: "Special Allowance", amount: result.specialAllowance }] : []),
        ];

    const deductions: AmountRow[] = [
      { label: "Provident Fund", amount: result.pfEmployee ?? 0 },
      { label: "ESIC", amount: result.esicEmployee ?? 0 },
      { label: "Professional Tax", amount: result.professionalTax ?? 0 },
      { label: "Income Tax (TDS)", amount: result.tds ?? 0 },
      ...(result.otherDeductions ? [{ label: "Other Deductions", amount: result.otherDeductions }] : []),
      ...(Array.isArray(result.adhocDeductions) ? (result.adhocDeductions as { label: string; amount: number }[]) : []),
    ];

    const loanRows: LoanRow[] = loans
      .filter((loan) => loan.status === "Active")
      .map((loan) => ({ label: loan.reason || loan.type, outstandingBalance: loan.outstandingBalance, monthlyInstallment: loan.monthlyInstallment }));

    const data: PayslipPdfData = {
      companyName: tenant?.name ?? "—",
      periodLabel: `${MONTH_NAMES[periodMonth - 1]} ${periodYear}`,
      employeeCode: employee.employeeCode,
      employeeName: employee.legalName,
      uan: taxProfile?.uan ?? undefined,
      pfAccountNumber: taxProfile?.pfAccountNumber ?? undefined,
      pensionAccountNumber: taxProfile?.pensionAccountNumber ?? undefined,
      esicNumber: taxProfile?.esicNumber ?? undefined,
      bankName: primaryBank?.bankName,
      bankAccountNumber: primaryBank?.accountNumber,
      earnings,
      arrears: result.arrearsIncluded ?? 0,
      deductions,
      grossEarnings: result.grossEarnings ?? 0,
      totalDeductions:
        (result.pfEmployee ?? 0) +
        (result.esicEmployee ?? 0) +
        (result.professionalTax ?? 0) +
        (result.tds ?? 0) +
        (result.otherDeductions ?? 0) +
        (Array.isArray(result.adhocDeductions) ? (result.adhocDeductions as { amount: number }[]).reduce((sum, d) => sum + d.amount, 0) : 0),
      netPay: result.netPay ?? 0,
      payableDays: result.payableDays,
      totalWorkingDays: result.totalWorkingDays,
      daysInMonth,
      absentDays: attendanceDays.filter((a) => a.status === "Absent").map((a) => a.date.getUTCDate()),
      halfDays: attendanceDays.filter((a) => a.status === "HalfDay").map((a) => a.date.getUTCDate()),
      loans: loanRows,
    };

    return this.pdfService.generatePayslipPdf(data);
  }
}
