import { MAX_LOAN_TENURE_MONTHS, exceedsMaxTenure, loanTenureMonths } from "./loan-limits";

describe("loan limits", () => {
  it("computes the instalment count", () => {
    expect(loanTenureMonths(1200, 100)).toBe(12);
    expect(loanTenureMonths(1000, 300)).toBe(4);
    expect(loanTenureMonths(10, 0)).toBe(Number.POSITIVE_INFINITY);
  });
  it("allows exactly 120 months and rejects 121", () => {
    expect(MAX_LOAN_TENURE_MONTHS).toBe(120);
    expect(exceedsMaxTenure(12_000, 100)).toBe(false);
    expect(exceedsMaxTenure(12_000.5, 100)).toBe(true);
    expect(exceedsMaxTenure(100_000_000, 1)).toBe(true);
    expect(exceedsMaxTenure(50_000, 50_000)).toBe(false);
  });
  it("does not trip on float noise", () => {
    expect(exceedsMaxTenure(0.1 * 3 * 4000, 0.1 * 3 * (4000 / 120))).toBe(false);
  });
});
