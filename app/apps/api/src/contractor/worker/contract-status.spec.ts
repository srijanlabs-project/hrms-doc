import { contractStatus, dateRangeError, daysBetween, utcToday } from "./contract-status";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const today = d("2026-12-17");

describe("contract status helpers", () => {
  it("truncates an instant to UTC midnight", () => {
    expect(utcToday(new Date("2026-12-17T23:59:59.000Z")).toISOString()).toBe("2026-12-17T00:00:00.000Z");
  });

  it("derives Upcoming / Active / Expired from dates, inclusive of both end days", () => {
    expect(contractStatus({ startDate: d("2026-12-18"), endDate: d("2027-01-01") }, false, today)).toBe("Upcoming");
    expect(contractStatus({ startDate: d("2026-12-17"), endDate: d("2026-12-17") }, false, today)).toBe("Active");
    expect(contractStatus({ startDate: d("2026-01-01"), endDate: d("2026-12-16") }, false, today)).toBe("Expired");
  });

  it("marks a renewed contract Superseded regardless of dates", () => {
    expect(contractStatus({ startDate: d("2026-01-01"), endDate: d("2027-01-01") }, true, today)).toBe("Superseded");
  });

  it("counts days to the end date", () => {
    expect(daysBetween(today, d("2027-01-16"))).toBe(30);
    expect(daysBetween(today, d("2026-12-16"))).toBe(-1);
  });

  it("rejects an end date before the start date", () => {
    expect(dateRangeError(d("2026-12-17"), d("2026-12-16"))?.code).toBe("END_BEFORE_START");
    expect(dateRangeError(d("2026-12-17"), d("2026-12-17"))).toBeNull();
    expect(dateRangeError(new Date("x"), d("2026-12-17"))?.field).toBe("startDate");
  });
});
