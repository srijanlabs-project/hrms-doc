import { MAX_PER_DIEM_DAYS, tripLengthDays } from "./per-diem.service";

describe("per diem trip bounds", () => {
  it("computes inclusive trip length", () => {
    expect(tripLengthDays(new Date("2026-12-01"), new Date("2026-12-01"))).toBe(1);
    expect(tripLengthDays(new Date("2026-12-01"), new Date("2026-12-05"))).toBe(5);
  });
  it("has a sane absolute ceiling", () => {
    expect(MAX_PER_DIEM_DAYS).toBe(90);
  });
});
