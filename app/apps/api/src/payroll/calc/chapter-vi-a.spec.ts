import { computeChapter6ADeductions, SECTION_80C_CAP, SECTION_80D_CAP } from "./chapter-vi-a";

describe("computeChapter6ADeductions", () => {
  it("returns 0 when no declaration exists", () => {
    expect(computeChapter6ADeductions(null)).toBe(0);
    expect(computeChapter6ADeductions(undefined)).toBe(0);
  });

  it("sums 80C/80D/80G uncapped when all are under their caps", () => {
    const result = computeChapter6ADeductions({ section80C: 100_000, section80D: 20_000, section80G: 5_000 });
    expect(result).toBe(125_000);
  });

  it("caps 80C at its statutory ceiling", () => {
    const result = computeChapter6ADeductions({ section80C: 300_000, section80D: 0, section80G: 0 });
    expect(result).toBe(SECTION_80C_CAP);
  });

  it("caps 80D at its statutory ceiling", () => {
    const result = computeChapter6ADeductions({ section80C: 0, section80D: 500_000, section80G: 0 });
    expect(result).toBe(SECTION_80D_CAP);
  });

  it("80G has no cap applied", () => {
    const result = computeChapter6ADeductions({ section80C: 0, section80D: 0, section80G: 1_000_000 });
    expect(result).toBe(1_000_000);
  });
});
