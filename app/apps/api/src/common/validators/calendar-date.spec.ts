import "reflect-metadata";
import { validateSync } from "class-validator";
import { IsCalendarDate, MaxDateSpanDays, inclusiveSpanDays, isCalendarDate, isWithinYearsOf, parseCalendarDate } from "./calendar-date";

describe("isCalendarDate", () => {
  it.each(["2026-01-31", "2024-02-29", "2026-12-31", "0001-01-01", "9999-12-31"])("accepts %s", (v) => expect(isCalendarDate(v)).toBe(true));
  it.each(["2026-02-30", "2026-02-29", "2025-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "2026-1-5", "26-01-01", "2026-01-01T00:00:00Z", " 2026-01-01", "", "0000-01-01"])(
    "rejects %j",
    (v) => expect(isCalendarDate(v)).toBe(false),
  );
  it("rejects non-strings", () => {
    for (const v of [undefined, null, 20260101, {}, ["2026-01-01"], new Date()]) expect(isCalendarDate(v)).toBe(false);
  });
  it("handles years below 100 without the Date.UTC 1900 offset", () => {
    expect(new Date(parseCalendarDate("0050-03-04")!).getUTCFullYear()).toBe(50);
  });
});

describe("isWithinYearsOf", () => {
  const now = new Date("2026-06-15T10:00:00Z");
  it("includes the boundary days and excludes beyond", () => {
    expect(isWithinYearsOf(parseCalendarDate("2024-06-15")!, 2, now)).toBe(true);
    expect(isWithinYearsOf(parseCalendarDate("2028-06-15")!, 2, now)).toBe(true);
    expect(isWithinYearsOf(parseCalendarDate("2024-06-14")!, 2, now)).toBe(false);
    expect(isWithinYearsOf(parseCalendarDate("2028-06-16")!, 2, now)).toBe(false);
    expect(isWithinYearsOf(parseCalendarDate("9999-12-31")!, 2, now)).toBe(false);
    expect(isWithinYearsOf(parseCalendarDate("0001-01-01")!, 2, now)).toBe(false);
  });
});

describe("inclusiveSpanDays", () => {
  it("counts inclusively and tolerates bad input", () => {
    expect(inclusiveSpanDays("2026-01-01", "2026-01-01")).toBe(1);
    expect(inclusiveSpanDays("2026-01-01", "2027-01-01")).toBe(366);
    expect(inclusiveSpanDays("2024-01-01", "2024-12-31")).toBe(366);
    expect(inclusiveSpanDays("nope", "2026-01-01")).toBeNull();
  });
});

class Sample {
  @IsCalendarDate({ withinYears: 2 }) startDate!: string;
  @IsCalendarDate({ withinYears: 2 }) @MaxDateSpanDays("startDate", 366) endDate!: string;
  @IsCalendarDate() any!: string;
}
function errorsFor(o: Partial<Sample>): string[] {
  return validateSync(Object.assign(new Sample(), { any: "2026-01-01", ...o })).map((e) => e.property);
}
const today = new Date().toISOString().slice(0, 10);

describe("decorators", () => {
  it("accepts good values", () => expect(errorsFor({ startDate: today, endDate: today })).toEqual([]));
  it("rejects impossible, out-of-window and over-long inputs", () => {
    expect(errorsFor({ startDate: "2026-02-30", endDate: today })).toContain("startDate");
    expect(errorsFor({ startDate: "0000-01-01", endDate: today })).toContain("startDate");
    expect(errorsFor({ startDate: today, endDate: "9999-12-31" })).toContain("endDate");
    expect(errorsFor({ any: "2026-02-30", startDate: today, endDate: today })).toContain("any");
  });
  it("limits the span to 366 days", () => {
    const y = new Date().getUTCFullYear();
    expect(errorsFor({ startDate: `${y}-01-01`, endDate: `${y}-12-31` })).not.toContain("endDate");
    expect(errorsFor({ startDate: `${y}-01-01`, endDate: `${y + 1}-01-02` })).toContain("endDate");
  });
});
