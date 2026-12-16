import { ForbiddenAppError } from "../errors/errors";
/**
 * "Security: Segregation of Duties" catalog gap closure — no one may
 * approve their own request, regardless of role. This deliberately runs
 * BEFORE the isAdminOverride check in each decide() call site: an org_admin
 * or hr_ops approving their own leave/expense request is exactly the case
 * SoD exists to block, so admin override must not bypass it.
 */
export function violatesSegregationOfDuties(requesterEmployeeId: string, actingEmployeeId: string | null | undefined): boolean {
  return !!actingEmployeeId && actingEmployeeId === requesterEmployeeId;
}

/**
 * Throws 403 if the acting user IS the employee the record is about (their own
 * raise, settlement, payout, referral bonus…). No admin override, by design.
 * `authRepository` is passed in rather than injected so any service can use this.
 */
export async function assertNotOwnRecord(
  authRepository: { findUserById(tenantId: string, userId: string): Promise<{ employeeId: string | null } | null> },
  correlationId: string,
  tenantId: string,
  actingUserId: string,
  subjectEmployeeId: string,
): Promise<void> {
  const user = await authRepository.findUserById(tenantId, actingUserId);
  if (violatesSegregationOfDuties(subjectEmployeeId, user?.employeeId)) {
    throw new ForbiddenAppError(correlationId);
  }
}
