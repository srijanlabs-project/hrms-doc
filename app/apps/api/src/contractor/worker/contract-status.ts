export type ContractStatus = "Upcoming" | "Active" | "Expired" | "Superseded";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight UTC of the given instant — contract dates are stored as calendar dates (UTC midnight). */
export function utcToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Whole calendar days from `today` to `date` (negative once past). */
export function daysBetween(today: Date, date: Date): number {
  return Math.round((date.getTime() - today.getTime()) / DAY_MS);
}

/**
 * Derived status — contracts have no stored status column. A contract replaced by a later renewal is
 * "Superseded" whatever its dates say; otherwise it is Upcoming/Active/Expired against today's date.
 */
export function contractStatus(contract: { startDate: Date; endDate: Date }, superseded: boolean, today: Date): ContractStatus {
  if (superseded) return "Superseded";
  if (contract.startDate.getTime() > today.getTime()) return "Upcoming";
  if (contract.endDate.getTime() < today.getTime()) return "Expired";
  return "Active";
}

/** Returns a field error when the end date is before the start date, else null. */
export function dateRangeError(start: Date, end: Date): { field: string; code: string; message: string } | null {
  if (Number.isNaN(start.getTime())) return { field: "startDate", code: "INVALID_DATE", message: "Enter a valid start date." };
  if (Number.isNaN(end.getTime())) return { field: "endDate", code: "INVALID_DATE", message: "Enter a valid end date." };
  if (end.getTime() < start.getTime()) return { field: "endDate", code: "END_BEFORE_START", message: "The end date cannot be before the start date." };
  return null;
}
