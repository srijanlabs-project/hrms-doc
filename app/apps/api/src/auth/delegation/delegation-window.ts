export const MAX_DELEGATION_DAYS = 90;

/** Pure: validates a delegation's date window. Returns field errors (empty when valid). */
export function validateDelegationWindow(start: Date, end: Date, now: Date = new Date()) {
  const errors: { field: string; code: string; message: string }[] = [];
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    errors.push({ field: "startDate", code: "INVALID_DATE", message: "startDate and endDate must be valid dates." });
    return errors;
  }
  if (end < start) {
    errors.push({ field: "endDate", code: "BEFORE_START", message: "endDate must be on or after startDate." });
    return errors;
  }
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (end < startOfToday) {
    errors.push({ field: "endDate", code: "IN_PAST", message: "endDate cannot be in the past." });
  }
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (days > MAX_DELEGATION_DAYS) {
    errors.push({ field: "endDate", code: "TOO_LONG", message: `A delegation can last at most ${MAX_DELEGATION_DAYS} days.` });
  }
  return errors;
}
