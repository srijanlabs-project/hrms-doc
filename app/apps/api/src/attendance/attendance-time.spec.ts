import { attendanceDayDate, localDateString, localDayRange, localTimeString } from "./attendance-time";

describe("attendance-time (IST)", () => {
  it("rolls the calendar date forward for the evening-UTC hours that are already tomorrow in India", () => {
    // 20:00 UTC on the 14th is 01:30 IST on the 15th.
    const t = new Date("2026-12-14T20:00:00Z");
    expect(localDateString(t)).toBe("2026-12-15");
    expect(localTimeString(t)).toBe("01:30");
  });

  it("keeps the same date for the morning hours", () => {
    const t = new Date("2026-12-15T03:32:11Z");
    expect(localDateString(t)).toBe("2026-12-15");
    expect(localTimeString(t)).toBe("09:02");
  });

  it("builds a 24h [start,end) range aligned to IST midnight", () => {
    const { start, end } = localDayRange("2026-12-15");
    expect(start.toISOString()).toBe("2026-12-14T18:30:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(24 * 3_600_000);
  });

  it("produces a UTC-midnight Date for the @db.Date column", () => {
    expect(attendanceDayDate("2026-12-15").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
});
