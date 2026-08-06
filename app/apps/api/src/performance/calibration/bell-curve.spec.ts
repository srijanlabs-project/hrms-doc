import { computeBellCurve } from "./bell-curve";

describe("computeBellCurve", () => {
  it("computes exact match to the target distribution", () => {
    // 10 cases matching the default 10/20/50/15/5 curve exactly: 1,2,5,2,1
    const ratings = [5, 4, 4, 3, 3, 3, 3, 3, 2, 1];
    const result = computeBellCurve(ratings);
    expect(result.totalCases).toBe(10);
    const byRating = new Map(result.buckets.map((b) => [b.rating, b]));
    expect(byRating.get(5)?.actualPct).toBe(10);
    expect(byRating.get(4)?.actualPct).toBe(20);
    expect(byRating.get(3)?.actualPct).toBe(50);
    expect(byRating.get(2)?.actualPct).toBe(10);
    expect(byRating.get(1)?.actualPct).toBe(10);
    expect(byRating.get(2)?.variancePct).toBe(-5);
    expect(byRating.get(1)?.variancePct).toBe(5);
  });

  it("returns buckets sorted descending by rating", () => {
    const result = computeBellCurve([3, 3, 3]);
    expect(result.buckets.map((b) => b.rating)).toEqual([5, 4, 3, 2, 1]);
  });

  it("handles zero cases without dividing by zero", () => {
    const result = computeBellCurve([]);
    expect(result.totalCases).toBe(0);
    for (const bucket of result.buckets) {
      expect(bucket.actualCount).toBe(0);
      expect(bucket.actualPct).toBe(0);
      expect(Number.isFinite(bucket.variancePct)).toBe(true);
    }
  });

  it("accepts a custom target distribution", () => {
    const custom = { 5: 25, 4: 25, 3: 25, 2: 25, 1: 0 };
    const result = computeBellCurve([5, 4, 3, 2], custom);
    const byRating = new Map(result.buckets.map((b) => [b.rating, b]));
    expect(byRating.get(1)?.targetPct).toBe(0);
    expect(byRating.get(5)?.targetPct).toBe(25);
  });
});
