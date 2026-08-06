/**
 * "Taxation: LTA exemption tracking" catalog gap closure — collapsed to the
 * simplest honest rule: exempt is whichever is smaller of what was actually
 * claimed and what the employee's LTA component actually paid out. Real LTA
 * rules (shortest-route domestic air/rail fare cap, only 2 journeys allowed
 * per 4-year block) are out of scope — no travel-booking/fare-lookup infra
 * exists here to compute them.
 */
export function computeLtaExemption(ltaClaimedAmount: number, ltaReceivedAnnual: number): number {
  return Math.max(0, Math.min(ltaClaimedAmount, ltaReceivedAnnual));
}
