import type { FieldError } from "../platform/errors/app-error";

const DAY_MS = 86_400_000;

/** Latest acceptable expense date: today in the furthest-ahead timezone (UTC+14), so legitimate "today" claims are never rejected. */
export function latestExpenseDate(now: Date): Date {
  const shifted = new Date(now.getTime() + 14 * 3_600_000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

export function earliestExpenseDate(now: Date): Date {
  return new Date(latestExpenseDate(now).getTime() - 366 * DAY_MS);
}

/** Pure sanity checks on client-supplied money/date fields of an expense claim. */
export function validateClaimBounds(
  input: { amount: number; gstAmount?: number | null; expenseDate: Date },
  now: Date = new Date(),
): FieldError[] {
  const errors: FieldError[] = [];
  if (Number.isNaN(input.expenseDate.getTime())) {
    errors.push({ field: "expenseDate", code: "INVALID_DATE", message: "expenseDate is not a valid date." });
  } else {
    if (input.expenseDate > latestExpenseDate(now)) {
      errors.push({ field: "expenseDate", code: "FUTURE_DATE", message: "expenseDate cannot be in the future." });
    }
    if (input.expenseDate < earliestExpenseDate(now)) {
      errors.push({ field: "expenseDate", code: "TOO_OLD", message: "Expenses older than one year cannot be claimed." });
    }
  }
  if (input.gstAmount !== undefined && input.gstAmount !== null) {
    if (input.gstAmount < 0 || input.gstAmount > input.amount) {
      errors.push({ field: "gstAmount", code: "OUT_OF_RANGE", message: "gstAmount must be between 0 and the claim amount." });
    }
  }
  return errors;
}
