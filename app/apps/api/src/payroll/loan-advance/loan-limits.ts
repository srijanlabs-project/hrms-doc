/** Bounds for loan / advance requests (INR). Generous on purpose; they exist to stop absurd or overflowing values. */
export const MAX_LOAN_PRINCIPAL = 100_000_000; // 10 crore
export const MIN_LOAN_AMOUNT = 0.01;
export const MIN_MONTHLY_INSTALLMENT = 1;
/** Longest allowed repayment: principal / monthlyInstallment rounded up may not exceed this many months (10 years). */
export const MAX_LOAN_TENURE_MONTHS = 120;

/** Number of monthly instalments needed to repay `principal` (ceil of principal / installment). Infinity for a non-positive instalment. */
export function loanTenureMonths(principal: number, monthlyInstallment: number): number {
  if (!(monthlyInstallment > 0)) return Number.POSITIVE_INFINITY;
  // Subtract a hair so 1200 / 10 = 120.00000000000001 style float noise does not round up an extra month.
  return Math.ceil(principal / monthlyInstallment - 1e-9);
}

export function exceedsMaxTenure(principal: number, monthlyInstallment: number): boolean {
  return loanTenureMonths(principal, monthlyInstallment) > MAX_LOAN_TENURE_MONTHS;
}
