import { round2 } from "./payroll-calculator";

/** "Interest-bearing loans" catalog gap closure — simple reducing-balance interest, accrued monthly on the outstanding balance. Null/0 rate = interest-free. */
export function computeMonthlyInterest(outstandingBalance: number, interestRatePercent: number | null | undefined): number {
  if (!interestRatePercent) return 0;
  return round2(outstandingBalance * (interestRatePercent / 100 / 12));
}
