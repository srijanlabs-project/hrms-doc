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
