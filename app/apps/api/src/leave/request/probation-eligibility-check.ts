/**
 * "Leave: probation-period eligibility" catalog gap closure — warn, never
 * block (same philosophy as grade-band-check.ts): Annual leave is
 * conventionally unavailable until confirmation in most Indian policies, but
 * this deliberately doesn't hard-block it — probation-leave rules vary too
 * much by tenant to encode as a rejection.
 */
export function checkProbationEligibility(leaveType: string, isOnProbation: boolean): string | undefined {
  if (isOnProbation && leaveType === "Annual") {
    return "This employee is currently on probation — Annual leave is not typically available until confirmation.";
  }
  return undefined;
}
