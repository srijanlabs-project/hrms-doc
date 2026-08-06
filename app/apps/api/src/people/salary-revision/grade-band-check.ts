import type { Grade } from "@prisma/client";

export type GradeBandCheckResult = { severity: "ok" | "warn"; message?: string };

/**
 * Foundation-phase compensation touchpoint for Grade/Designation wiring — warn-only,
 * never blocks. No live tenant has this validation today, so a hard block would
 * reject existing out-of-band compensation; a per-tenant feature flag can promote
 * this to "block" later once a tenant explicitly opts in. Full CTC structuring
 * (LTA/conveyance/employer-PF-as-CTC-component) is a separate, later phase — this
 * only checks the flat monthlyBasic against the grade's band.
 */
export function checkGradeBand(monthlyBasic: number, grade: Grade | null | undefined): GradeBandCheckResult {
  if (!grade) return { severity: "ok" };

  if (grade.minCompensation != null && monthlyBasic < grade.minCompensation) {
    return {
      severity: "warn",
      message: `₹${monthlyBasic} is below Grade ${grade.code}'s minimum (₹${grade.minCompensation}).`,
    };
  }
  if (grade.maxCompensation != null && monthlyBasic > grade.maxCompensation) {
    return {
      severity: "warn",
      message: `₹${monthlyBasic} exceeds Grade ${grade.code}'s maximum (₹${grade.maxCompensation}).`,
    };
  }
  return { severity: "ok" };
}
