export interface KeyValueRow {
  label: string;
  value: string;
}

export interface AmountRow {
  label: string;
  amount: number;
}

export interface LoanRow {
  label: string;
  outstandingBalance: number;
  monthlyInstallment: number;
}

export interface PayslipPdfData {
  companyName: string;
  periodLabel: string;
  employeeCode: string;
  employeeName: string;
  payslipLocation?: string;
  uan?: string;
  pfAccountNumber?: string;
  pensionAccountNumber?: string;
  esicNumber?: string;
  bankName?: string;
  bankAccountNumber?: string;

  earnings: AmountRow[];
  arrears: number;
  deductions: AmountRow[];
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;

  payableDays: number;
  totalWorkingDays: number;
  daysInMonth: number;
  /** 1-based day numbers this employee was Absent or HalfDay this month. */
  absentDays: number[];
  halfDays: number[];

  loans: LoanRow[];
}

export interface GrossExemptTaxableRow {
  label: string;
  gross: number;
  exempt: number;
  taxable: number;
}

export interface MonthColumnRow {
  label: string;
  /** One value per month, in the same order as `monthLabels` on the parent table. */
  values: (number | null)[];
  total: number;
}

export interface FnfStatementPdfData {
  companyName: string;
  employeeCode: string;
  employeeName: string;
  department?: string;
  designation?: string;
  band?: string;
  costCenter?: string;
  dob?: string;
  doj?: string;
  exitDate: string;
  pan?: string;
  uan?: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  leaveEncashmentDays: number;

  earnings: AmountRow[];
  deductions: AmountRow[];
  grossEarnings: number;
  totalDeductions: number;
  netPayable: number;
  netPayableInWords: string;

  taxRegime: "Old" | "New";
  taxWorksheet: {
    standardDeduction: number;
    previousEmployerTaxableIncome: number;
    previousEmployerProfessionalTax: number;
    chapter6ADeductions: number;
    taxableIncome: number;
    totalTax: number;
    taxRebateUnder87A: number;
    surcharge: number;
    healthAndEducationCess: number;
    netTax: number;
    taxDeductedTillDate: number;
    taxToBeDeducted: number;
  };
  grossExemptTaxableRows: GrossExemptTaxableRow[];

  /** Apr-Mar column labels, e.g. "APR", "MAY", ... */
  monthLabels: string[];
  hraTable: MonthColumnRow[];
  tdsRow: MonthColumnRow;
}
