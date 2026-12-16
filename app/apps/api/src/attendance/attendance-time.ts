/**
 * Calendar-day boundaries for attendance. Staffsy's payroll/statutory logic is
 * India-first, and IST (UTC+05:30) has no daylight saving, so a fixed offset is
 * exact. If a non-IST tenant is ever onboarded this becomes a per-tenant
 * setting; every caller goes through here so that's a one-file change.
 */
const IST_OFFSET_MINUTES = 330;

/** "YYYY-MM-DD" of the given instant on the IST calendar. */
export function localDateString(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** "HH:mm" of the given instant on the IST clock (the format AttendanceDay.checkInTime/OutTime use). */
export function localTimeString(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(11, 16);
}

/** [start, end) of an IST calendar day, as UTC instants. */
export function localDayRange(dateString: string): { start: Date; end: Date } {
  const start = new Date(Date.parse(`${dateString}T00:00:00.000Z`) - IST_OFFSET_MINUTES * 60_000);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) };
}

/** The value for AttendanceDay.date (a @db.Date column) for an IST calendar day. */
export function attendanceDayDate(dateString: string): Date {
  return new Date(`${dateString}T00:00:00.000Z`);
}
