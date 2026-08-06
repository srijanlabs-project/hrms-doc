import { computeAnnualTaxWorksheet } from "./annual-tax-worksheet";

describe("computeAnnualTaxWorksheet", () => {
  it("new regime: full 87A rebate below the ₹7L threshold results in zero net tax", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "New",
      taxableEarningsThisEmployer: 500_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });
    // taxableIncome = 500000 - 75000 (new-regime standard deduction) = 425000, under the 700000 rebate threshold.
    expect(result.standardDeduction).toBe(75_000);
    expect(result.taxableIncome).toBe(425_000);
    expect(result.totalTax).toBeGreaterThan(0);
    expect(result.taxRebateUnder87A).toBe(result.totalTax);
    expect(result.netTax).toBe(0);
    expect(result.taxToBeDeducted).toBe(0);
  });

  it("new regime: above the ₹7L threshold, no rebate applies and cess is added", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "New",
      taxableEarningsThisEmployer: 900_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });
    // taxableIncome = 900000 - 75000 = 825000: (700000-300000)*5% + (825000-700000)*10% = 20000 + 12500 = 32500
    expect(result.taxableIncome).toBe(825_000);
    expect(result.totalTax).toBe(32_500);
    expect(result.taxRebateUnder87A).toBe(0);
    expect(result.taxDue).toBe(32_500);
    expect(result.healthAndEducationCess).toBe(round2(32_500 * 0.04));
    expect(result.netTax).toBe(round2(32_500 * 1.04));
  });

  it("old regime: standard deduction is ₹50,000 (not the new regime's ₹75,000), and the 87A rebate is capped at ₹12,500", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "Old",
      taxableEarningsThisEmployer: 350_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });
    // taxableIncome = 350000 - 50000 = 300000: (300000-250000)*5% = 2500, under the 500000 old-regime rebate threshold.
    expect(result.standardDeduction).toBe(50_000);
    expect(result.taxableIncome).toBe(300_000);
    expect(result.totalTax).toBe(2_500);
    expect(result.taxRebateUnder87A).toBe(2_500);
    expect(result.netTax).toBe(0);
  });

  it("old regime: above the ₹5L threshold, no rebate applies", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "Old",
      taxableEarningsThisEmployer: 600_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });
    // taxableIncome = 550000: (500000-250000)*5% + (550000-500000)*20% = 12500 + 10000 = 22500
    expect(result.taxableIncome).toBe(550_000);
    expect(result.totalTax).toBe(22_500);
    expect(result.taxRebateUnder87A).toBe(0);
    expect(result.netTax).toBe(round2(22_500 * 1.04));
  });

  it("caps Chapter VI-A deductions via the shared 80C/80D helper before computing taxable income", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "New",
      taxableEarningsThisEmployer: 900_000,
      chapter6ADeclaration: { section80C: 300_000, section80D: 0, section80G: 0 },
      tdsDeductedTillDateThisEmployer: 0,
    });
    // 80C capped at 150000: taxableIncome = 900000 - 75000 - 150000 = 675000, under the 700000 rebate threshold.
    expect(result.chapter6ADeductions).toBe(150_000);
    expect(result.taxableIncome).toBe(675_000);
    expect(result.netTax).toBe(0);
  });

  it("combines prior-employer gross salary and TDS into the same-FY worksheet (mid-year joiner)", () => {
    const result = computeAnnualTaxWorksheet({
      taxRegime: "New",
      taxableEarningsThisEmployer: 0,
      chapter6ADeclaration: null,
      priorEmployerGrossSalary: 500_000,
      priorEmployerTdsDeducted: 2_000,
      tdsDeductedTillDateThisEmployer: 1_000,
    });
    expect(result.previousEmployerTaxableIncome).toBe(500_000);
    expect(result.taxableIncome).toBe(425_000);
    expect(result.netTax).toBe(0);
    expect(result.taxDeductedPreviousEmployer).toBe(2_000);
    expect(result.taxDeductedTillDate).toBe(3_000);
    expect(result.taxToBeDeducted).toBe(0);
  });

  it("new regime surcharge is capped at 25% (no 37% top tier) while old regime still applies 37% at the same high income", () => {
    // Push taxableIncome comfortably past the ₹5Cr top surcharge breakpoint for both regimes.
    const newRegime = computeAnnualTaxWorksheet({
      taxRegime: "New",
      taxableEarningsThisEmployer: 51_075_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });
    const oldRegime = computeAnnualTaxWorksheet({
      taxRegime: "Old",
      taxableEarningsThisEmployer: 51_050_000,
      chapter6ADeclaration: null,
      tdsDeductedTillDateThisEmployer: 0,
    });

    expect(round2(newRegime.surcharge / newRegime.taxDue)).toBe(0.25);
    expect(round2(oldRegime.surcharge / oldRegime.taxDue)).toBe(0.37);
  });
});

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
