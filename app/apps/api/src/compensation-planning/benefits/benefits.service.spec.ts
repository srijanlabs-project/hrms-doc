import { validateLifeEventDate } from "./benefits.service";

const now = new Date("2026-12-16T10:00:00Z");
const codes = (e: { code: string }[]) => e.map((x) => x.code);

describe("validateLifeEventDate", () => {
  it("accepts today and a recent date", () => {
    expect(validateLifeEventDate(new Date("2026-12-16"), now, false)).toEqual([]);
    expect(validateLifeEventDate(new Date("2026-12-01"), now, false)).toEqual([]);
  });
  it("rejects future dates for everyone", () => {
    expect(codes(validateLifeEventDate(new Date("2026-12-17"), now, false))).toEqual(["FUTURE_DATE"]);
    expect(codes(validateLifeEventDate(new Date("2026-12-17"), now, true))).toEqual(["FUTURE_DATE"]);
  });
  it("rejects old dates for non-HR only", () => {
    expect(codes(validateLifeEventDate(new Date("2026-10-01"), now, false))).toEqual(["TOO_OLD"]);
    expect(validateLifeEventDate(new Date("2026-10-01"), now, true)).toEqual([]);
  });
});
