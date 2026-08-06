/**
 * "Bell curve" catalog gap closure — a computed forced-distribution report
 * over existing Calibration session data, not a new stored model. Pure
 * function (no DB access, easy to unit-test in isolation — same philosophy
 * as payroll-calculator.ts). Standard 5-point forced curve: rating 5 ~10%,
 * 4 ~20%, 3 ~50%, 2 ~15%, 1 ~5% — a common default, not a regulatory figure,
 * so it's a parameter rather than hardcoded.
 */
export const DEFAULT_TARGET_DISTRIBUTION: Record<number, number> = {
  5: 10,
  4: 20,
  3: 50,
  2: 15,
  1: 5,
};

export interface BellCurveBucket {
  rating: number;
  targetPct: number;
  actualCount: number;
  actualPct: number;
  variancePct: number;
}

export function computeBellCurve(
  ratings: number[],
  targetDistribution: Record<number, number> = DEFAULT_TARGET_DISTRIBUTION,
): { totalCases: number; buckets: BellCurveBucket[] } {
  const totalCases = ratings.length;
  const counts = new Map<number, number>();
  for (const r of ratings) {
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }

  const buckets = Object.entries(targetDistribution)
    .map(([ratingStr, targetPct]) => {
      const rating = Number(ratingStr);
      const actualCount = counts.get(rating) ?? 0;
      const actualPct = totalCases > 0 ? Math.round((actualCount / totalCases) * 1000) / 10 : 0;
      return {
        rating,
        targetPct,
        actualCount,
        actualPct,
        variancePct: Math.round((actualPct - targetPct) * 10) / 10,
      };
    })
    .sort((a, b) => b.rating - a.rating);

  return { totalCases, buckets };
}
