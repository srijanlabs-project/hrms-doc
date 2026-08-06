/**
 * Indian financial year: April through March of the following calendar year.
 * "2026-27" spans April 2026 - March 2027 (12 months, always in this order).
 */
export function financialYearMonths(financialYear: string): { year: number; month: number }[] {
  const startYear = Number(financialYear.split("-")[0]);
  const months: { year: number; month: number }[] = [];
  for (let m = 4; m <= 12; m++) months.push({ year: startYear, month: m });
  for (let m = 1; m <= 3; m++) months.push({ year: startYear + 1, month: m });
  return months;
}

/** e.g. a Date of 2026-08-01 (August, after the April start) -> "2026-27"; a Date of 2026-02-01 (before April) -> "2025-26". */
export function financialYearOf(date: Date): string {
  const calendarMonth = date.getUTCMonth() + 1;
  const startYear = calendarMonth >= 4 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}
