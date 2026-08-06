/**
 * Indian numbering (Lakh/Crore) integer-to-words, for the F&F statement's
 * "Net Pay in words" line (e.g. "THIRTEEN LAKHS SEVENTY EIGHT THOUSAND NINE
 * HUNDRED FIVE ONLY"). Rupees only — paise are rounded away, same as every
 * real payslip's words line does.
 */
const ONES = [
  "", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE",
  "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN",
];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];

function threeDigitsToWords(value: number): string {
  const parts: string[] = [];
  if (value >= 100) {
    parts.push(`${ONES[Math.floor(value / 100)]} HUNDRED`);
    value %= 100;
  }
  if (value >= 20) {
    parts.push(TENS[Math.floor(value / 10)]);
    value %= 10;
  }
  if (value > 0) {
    parts.push(ONES[value]);
  }
  return parts.join(" ");
}

export function numberToIndianWords(amount: number): string {
  const rupees = Math.round(Math.abs(amount));
  if (rupees === 0) return "ZERO ONLY";

  const crore = Math.floor(rupees / 1_00_00_000);
  const lakh = Math.floor((rupees % 1_00_00_000) / 1_00_000);
  const thousand = Math.floor((rupees % 1_00_000) / 1_000);
  const hundred = rupees % 1_000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} CRORE${crore > 1 ? "S" : ""}`);
  if (lakh > 0) parts.push(`${threeDigitsToWords(lakh)} LAKH${lakh > 1 ? "S" : ""}`);
  if (thousand > 0) parts.push(`${threeDigitsToWords(thousand)} THOUSAND`);
  if (hundred > 0) parts.push(threeDigitsToWords(hundred));

  return `${parts.join(" ")} ONLY`;
}
