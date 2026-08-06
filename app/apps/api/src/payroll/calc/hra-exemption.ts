/**
 * "Taxation: HRA exemption calculation" catalog gap closure — the standard
 * Section 10(13A) formula: least of (a) HRA actually received, (b) rent paid
 * minus 10% of basic, (c) 50% of basic (metro) or 40% (non-metro). All
 * annualized inputs. Pure and DB-free like payroll-calculator.ts; this is a
 * declaration-time exemption estimate, not fed back into the monthly TDS
 * engine (see InvestmentDeclaration's schema comment for why).
 */
export interface HraExemptionInput {
  basicMonthly: number;
  hraReceivedMonthly: number;
  rentPaidMonthly: number;
  isMetroCity: boolean;
}

export function computeHraExemption(input: HraExemptionInput): number {
  if (input.rentPaidMonthly <= 0) return 0;

  const basicAnnual = input.basicMonthly * 12;
  const hraReceivedAnnual = input.hraReceivedMonthly * 12;
  const rentPaidAnnual = input.rentPaidMonthly * 12;

  const excessRentOverTenPercentBasic = Math.max(0, rentPaidAnnual - basicAnnual * 0.1);
  const percentOfBasic = basicAnnual * (input.isMetroCity ? 0.5 : 0.4);

  return Math.round(Math.max(0, Math.min(hraReceivedAnnual, excessRentOverTenPercentBasic, percentOfBasic)));
}

/** One calendar month's exact figures — no annualizing, unlike HraExemptionInput above. */
export interface MonthlyHraInput {
  periodYear: number;
  periodMonth: number;
  basic: number;
  hraReceived: number;
  /** From InvestmentDeclaration — one flat value per FY today (see the F&F statement plan's documented simplification), applied to every month. */
  rentPaid: number;
  isMetroCity: boolean;
}

export interface MonthlyHraRow {
  periodYear: number;
  periodMonth: number;
  basic: number;
  hraReceived: number;
  rentPaid: number;
  excessRentOverTenPercentBasic: number;
  exemption: number;
}

/**
 * "F&F month-by-month HRA exemption table" gap closure — same Section
 * 10(13A) least-of-three formula as computeHraExemption() above, applied per
 * calendar month instead of once annualized, so a real F&F statement can
 * print the Apr-Mar Basic/HRA/Rent/Exemption breakdown table.
 * computeHraExemption() itself is untouched — Form16Service's existing call
 * site keeps working unchanged.
 */
export function computeHraExemptionMonthly(months: MonthlyHraInput[]): { rows: MonthlyHraRow[]; total: number } {
  const rows = months.map((month): MonthlyHraRow => {
    if (month.rentPaid <= 0) {
      return { ...month, rentPaid: month.rentPaid, excessRentOverTenPercentBasic: 0, exemption: 0 };
    }
    const excessRentOverTenPercentBasic = Math.max(0, month.rentPaid - month.basic * 0.1);
    const percentOfBasic = month.basic * (month.isMetroCity ? 0.5 : 0.4);
    const exemption = Math.round(Math.max(0, Math.min(month.hraReceived, excessRentOverTenPercentBasic, percentOfBasic)));
    return { ...month, excessRentOverTenPercentBasic: Math.round(excessRentOverTenPercentBasic), exemption };
  });

  return { rows, total: rows.reduce((sum, row) => sum + row.exemption, 0) };
}
