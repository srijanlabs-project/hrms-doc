import { PdfService } from "./pdf.service";
import type { FnfStatementPdfData, PayslipPdfData } from "./pdf.types";
import { numberToIndianWords } from "./number-to-words";

const MINIMAL_PAYSLIP: PayslipPdfData = {
  companyName: "Acme Corp",
  periodLabel: "April 2026",
  employeeCode: "ENG-101",
  employeeName: "Jane Doe",
  earnings: [{ label: "Basic", amount: 50_000 }],
  arrears: 0,
  deductions: [{ label: "Provident Fund", amount: 6_000 }],
  grossEarnings: 50_000,
  totalDeductions: 6_000,
  netPay: 44_000,
  payableDays: 30,
  totalWorkingDays: 30,
  daysInMonth: 30,
  absentDays: [],
  halfDays: [],
  loans: [],
};

const MINIMAL_FNF: FnfStatementPdfData = {
  companyName: "Acme Corp",
  employeeCode: "ENG-101",
  employeeName: "Jane Doe",
  exitDate: "2026-02-28",
  leaveEncashmentDays: 10,
  earnings: [{ label: "Final Month Net Pay", amount: 40_000 }],
  deductions: [],
  grossEarnings: 40_000,
  totalDeductions: 0,
  netPayable: 40_000,
  netPayableInWords: numberToIndianWords(40_000),
  taxRegime: "New",
  taxWorksheet: {
    standardDeduction: 75_000,
    previousEmployerTaxableIncome: 0,
    previousEmployerProfessionalTax: 0,
    chapter6ADeductions: 0,
    taxableIncome: 0,
    totalTax: 0,
    taxRebateUnder87A: 0,
    surcharge: 0,
    healthAndEducationCess: 0,
    netTax: 0,
    taxDeductedTillDate: 0,
    taxToBeDeducted: 0,
  },
  grossExemptTaxableRows: [],
  monthLabels: ["APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR"],
  hraTable: [{ label: "Basic Salary", values: new Array(12).fill(0), total: 0 }],
  tdsRow: { label: "TDS Deducted", values: new Array(12).fill(null), total: 0 },
};

function isPdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 4).toString("ascii") === "%PDF";
}

describe("PdfService", () => {
  const service = new PdfService();

  it("generates a real PDF for a minimal payslip", async () => {
    const buffer = await service.generatePayslipPdf(MINIMAL_PAYSLIP);
    expect(isPdf(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(500);
  });

  it("generates a payslip PDF with a full earnings/attendance/loan breakdown without throwing", async () => {
    const buffer = await service.generatePayslipPdf({
      ...MINIMAL_PAYSLIP,
      earnings: [
        { label: "Basic", amount: 217_331.26 },
        { label: "House Rent Allowance", amount: 108_665.63 },
        { label: "Conveyance Allowance", amount: 1_600 },
      ],
      arrears: 7_244.37,
      deductions: [
        { label: "Provident Fund", amount: 26_080 },
        { label: "Professional Tax", amount: 200 },
        { label: "Income Tax", amount: 149_692 },
      ],
      absentDays: [5, 12],
      halfDays: [20],
      loans: [{ label: "Housing Loan", outstandingBalance: 500_000, monthlyInstallment: 15_000 }],
    });
    expect(isPdf(buffer)).toBe(true);
  });

  it("generates a real PDF for a minimal F&F statement", async () => {
    const buffer = await service.generateFnfStatementPdf(MINIMAL_FNF);
    expect(isPdf(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(500);
  });

  it("generates an F&F statement PDF with a full tax worksheet and gross/exempt/taxable rows without throwing", async () => {
    const buffer = await service.generateFnfStatementPdf({
      ...MINIMAL_FNF,
      taxRegime: "Old",
      earnings: [
        { label: "ExGratia", amount: 10_000 },
        { label: "Leave Encashment Allowance", amount: 526_823 },
        { label: "Gratuity Payment", amount: 729_447 },
      ],
      grossExemptTaxableRows: [
        { label: "ExGratia", gross: 10_000, exempt: 0, taxable: 10_000 },
        { label: "Leave Encashment Allowance", gross: 526_823, exempt: 300_000, taxable: 226_823 },
        { label: "Gratuity Payment", gross: 729_447, exempt: 729_447, taxable: 0 },
      ],
      taxWorksheet: { ...MINIMAL_FNF.taxWorksheet, taxableIncome: 299_460, totalTax: 2_473, taxRebateUnder87A: 2_473 },
    });
    expect(isPdf(buffer)).toBe(true);
  });
});
