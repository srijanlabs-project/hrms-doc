import { computeLtaExemption } from "./lta-exemption";

describe("computeLtaExemption", () => {
  it("is capped by the amount actually received when claim exceeds it", () => {
    expect(computeLtaExemption(50_000, 30_000)).toBe(30_000);
  });

  it("is capped by the claimed amount when it is smaller", () => {
    expect(computeLtaExemption(10_000, 30_000)).toBe(10_000);
  });

  it("never goes negative", () => {
    expect(computeLtaExemption(-5000, 30_000)).toBe(0);
  });
});
