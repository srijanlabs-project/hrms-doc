/**
 * Shared CSV cell escaping for every export in the system.
 *
 *  - CSV/formula injection: a *string* starting with = + - @ TAB or CR is executed as a
 *    formula by Excel/Sheets/LibreOffice, so it is prefixed with `'`. Real numbers, bigints
 *    and booleans are never prefixed (a negative number column must stay numeric).
 *  - Values containing a comma, double quote, CR or LF are quoted, with embedded quotes doubled.
 */
const FORMULA_TRIGGER = /^[=+\-@\t\r\n]/;
const NEEDS_QUOTING = /[",\r\n]/;

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = typeof value === "string" ? value : String(value);
  if (typeof value === "string" && FORMULA_TRIGGER.test(str)) str = `'${str}`;
  return NEEDS_QUOTING.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}
