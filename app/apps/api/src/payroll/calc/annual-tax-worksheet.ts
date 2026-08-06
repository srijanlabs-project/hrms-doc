import { computeChapter6ADeductions, type Chapter6ADeclarationInput } from "./chapter-vi-a";
import { CESS_RATE, round2, SECTION_87A_REBATE_THRESHOLD, STANDARD_DEDUCTION, TDS_SLABS } from "./payroll-calculator";

/**
 * Full annual income-tax worksheet for a Full & Final settlement statement —
 * unlike computeMonthlyTds() in payroll-calculator.ts (which only estimates
 * new-regime monthly TDS off one month's gross), this reconstructs the
 * complete old-vs-new-regime worksheet a real F&F settlement prints:
 * standard deduction, Chapter VI-A, prior-employer income, slab tax, Section
 * 87A rebate, surcharge, and cess.
 *
 * Deliberate simplifications (see the implementation plan):
 * - No marginal relief on the 87A rebate or surcharge — both use the same
 *   "full amount below threshold" style payroll-calculator.ts already uses.
 * - No senior/super-senior citizen slab variants — one flat slab table per regime.
 * - "Previous employer professional tax" is always 0 — not tracked anywhere
 *   in PriorEmploymentIncome today.
 */

/** Old regime's standard deduction has stayed ₹50,000 since its 2018 introduction — distinct from the new regime's current ₹75,000 (STANDARD_DEDUCTION in payroll-calculator.ts). */
const OLD_REGIME_STANDARD_DEDUCTION = 50_000;
const OLD_REGIME_87A_THRESHOLD = 500_000;
const OLD_REGIME_87A_MAX_REBATE = 12_500;

interface SlabRate {
  upTo: number;
  rate: number;
}

const OLD_REGIME_SLABS: SlabRate[] = [
  { upTo: 250_000, rate: 0 },
  { upTo: 500_000, rate: 0.05 },
  { upTo: 1_000_000, rate: 0.2 },
  { upTo: Infinity, rate: 0.3 },
];

const OLD_REGIME_SURCHARGE_SLABS: SlabRate[] = [
  { upTo: 5_000_000, rate: 0 },
  { upTo: 10_000_000, rate: 0.1 },
  { upTo: 20_000_000, rate: 0.15 },
  { upTo: 50_000_000, rate: 0.25 },
  { upTo: Infinity, rate: 0.37 },
];

/** New regime surcharge is capped at 25% (no 37% top tier) — a stable statutory rule since FY2023-24. */
const NEW_REGIME_SURCHARGE_SLABS: SlabRate[] = [
  { upTo: 5_000_000, rate: 0 },
  { upTo: 10_000_000, rate: 0.1 },
  { upTo: 20_000_000, rate: 0.15 },
  { upTo: Infinity, rate: 0.25 },
];

function computeSlabTax(taxableIncome: number, slabs: SlabRate[]): number {
  let tax = 0;
  let lowerBound = 0;
  for (const slab of slabs) {
    if (taxableIncome <= lowerBound) break;
    const amountInSlab = Math.min(taxableIncome, slab.upTo) - lowerBound;
    tax += amountInSlab * slab.rate;
    lowerBound = slab.upTo;
  }
  return tax;
}

function computeSurcharge(taxableIncome: number, taxBeforeSurcharge: number, slabs: SlabRate[]): number {
  const rate = slabs.find((slab) => taxableIncome <= slab.upTo)?.rate ?? slabs[slabs.length - 1].rate;
  return round2(taxBeforeSurcharge * rate);
}

export interface AnnualTaxWorksheetInput {
  taxRegime: "Old" | "New";
  /** Gross taxable earnings for this employer this FY, AFTER exemptions (HRA/LTA/gratuity/leave-encashment) are already subtracted — i.e. the settlement's own taxable component. */
  taxableEarningsThisEmployer: number;
  chapter6ADeclaration: Chapter6ADeclarationInput | null;
  priorEmployerGrossSalary?: number;
  priorEmployerTdsDeducted?: number;
  /** Sum of PayrollRunResult.tds already deposited with this employer for the FY. */
  tdsDeductedTillDateThisEmployer: number;
}

export interface AnnualTaxWorksheetResult {
  standardDeduction: number;
  previousEmployerTaxableIncome: number;
  previousEmployerProfessionalTax: number;
  chapter6ADeductions: number;
  taxableIncome: number;
  totalTax: number;
  taxRebateUnder87A: number;
  surcharge: number;
  taxDue: number;
  healthAndEducationCess: number;
  netTax: number;
  taxDeductedPreviousEmployer: number;
  taxDeductedTillDate: number;
  taxToBeDeducted: number;
}

export function computeAnnualTaxWorksheet(input: AnnualTaxWorksheetInput): AnnualTaxWorksheetResult {
  const isOldRegime = input.taxRegime === "Old";
  const standardDeduction = isOldRegime ? OLD_REGIME_STANDARD_DEDUCTION : STANDARD_DEDUCTION;
  const previousEmployerTaxableIncome = round2(input.priorEmployerGrossSalary ?? 0);
  const previousEmployerProfessionalTax = 0;
  const chapter6ADeductions = round2(computeChapter6ADeductions(input.chapter6ADeclaration));

  const combinedGross = input.taxableEarningsThisEmployer + previousEmployerTaxableIncome;
  const taxableIncome = round2(Math.max(0, combinedGross - standardDeduction - chapter6ADeductions));

  const slabs = isOldRegime ? OLD_REGIME_SLABS : TDS_SLABS;
  let totalTax = round2(computeSlabTax(taxableIncome, slabs));

  let taxRebateUnder87A = 0;
  if (isOldRegime) {
    if (taxableIncome <= OLD_REGIME_87A_THRESHOLD) {
      taxRebateUnder87A = round2(Math.min(totalTax, OLD_REGIME_87A_MAX_REBATE));
    }
  } else if (taxableIncome <= SECTION_87A_REBATE_THRESHOLD) {
    taxRebateUnder87A = totalTax;
  }

  const taxDue = round2(Math.max(0, totalTax - taxRebateUnder87A));
  const surcharge = round2(computeSurcharge(taxableIncome, taxDue, isOldRegime ? OLD_REGIME_SURCHARGE_SLABS : NEW_REGIME_SURCHARGE_SLABS));
  const healthAndEducationCess = round2((taxDue + surcharge) * CESS_RATE);
  const netTax = round2(taxDue + surcharge + healthAndEducationCess);

  const taxDeductedPreviousEmployer = round2(input.priorEmployerTdsDeducted ?? 0);
  const taxDeductedTillDate = round2(input.tdsDeductedTillDateThisEmployer + taxDeductedPreviousEmployer);
  const taxToBeDeducted = round2(Math.max(0, netTax - taxDeductedTillDate));

  return {
    standardDeduction,
    previousEmployerTaxableIncome,
    previousEmployerProfessionalTax,
    chapter6ADeductions,
    taxableIncome,
    totalTax,
    taxRebateUnder87A,
    surcharge,
    taxDue,
    healthAndEducationCess,
    netTax,
    taxDeductedPreviousEmployer,
    taxDeductedTillDate,
    taxToBeDeducted,
  };
}
