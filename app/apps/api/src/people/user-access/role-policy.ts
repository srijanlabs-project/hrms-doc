import { AppError } from "../../platform/errors/app-error";

/**
 * Admin-tier roles. Anyone holding either can read/alter nearly everything, so
 * changing who holds them is itself restricted to org_admin — otherwise an
 * hr_ops user (who may open the user-access screen) could simply grant
 * themselves org_admin. "employee" and "manager" are the only roles hr_ops
 * may hand out.
 */
export const PRIVILEGED_ROLES: readonly string[] = ["org_admin", "hr_ops"];

/**
 * `extraPrivileged` = custom role codes (role_definitions) that are linked to admin-tier
 * permissions (see security/role-catalog/permission-catalog.ts) — they are treated exactly
 * like org_admin/hr_ops: only an org_admin may hand them out or touch their holders.
 */
export const isPrivilegedRole = (role: string, extraPrivileged: readonly string[] = []): boolean =>
  PRIVILEGED_ROLES.includes(role) || extraPrivileged.includes(role);
export const holdsPrivilegedRole = (roles: readonly string[], extraPrivileged: readonly string[] = []): boolean =>
  roles.some((r) => isPrivilegedRole(r, extraPrivileged));

export function roleGovernanceError(message: string, httpStatus: 403 | 409 = 403): AppError {
  return new AppError({
    errorRef: httpStatus === 403 ? "ERR-AUTHZ-ROLE-001" : "ERR-ROLE-LAST-ADMIN-001",
    code: httpStatus === 403 ? "AUTHZ-ROLE-001" : "ROLE-LAST-ADMIN-001",
    category: httpStatus === 403 ? "authorization" : "state-conflict",
    severity: "high",
    httpStatus,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-USER",
  });
}

export interface RoleChangeInput {
  actorUserId: string;
  actorRoles: readonly string[];
  targetUserId: string;
  /** Roles the target holds today; empty for a brand-new login. */
  currentRoles: readonly string[];
  newRoles: readonly string[];
  /** Custom roles that count as admin tier (resolved from the role catalog by the service). */
  privilegedCustomRoles?: readonly string[];
}

/**
 * Pure authorisation rule for assigning/removing roles. Throws a 403 AppError
 * when violated. Does NOT cover the "last org_admin" invariant (needs a DB
 * count) — see assertNotLastOrgAdmin.
 */
export function assertCanChangeRoles(input: RoleChangeInput): void {
  const actorIsOrgAdmin = input.actorRoles.includes("org_admin");
  if (input.actorUserId === input.targetUserId) {
    throw roleGovernanceError("You cannot change your own roles.");
  }
  if (actorIsOrgAdmin) return;
  // Non-org_admin (hr_ops): may not touch a user who already holds an admin-tier role, nor grant one to anyone.
  const extra = input.privilegedCustomRoles ?? [];
  if (holdsPrivilegedRole(input.currentRoles, extra) || holdsPrivilegedRole(input.newRoles, extra)) {
    throw roleGovernanceError("Only an org admin can assign or change admin-level roles (org_admin, hr_ops, or custom roles with admin-level permissions).");
  }
}

/** Authorisation for minting a brand-new login (no target user yet). */
export function assertCanGrantRolesAtProvisioning(
  actorRoles: readonly string[],
  roles: readonly string[],
  privilegedCustomRoles: readonly string[] = [],
): void {
  if (!actorRoles.includes("org_admin") && holdsPrivilegedRole(roles, privilegedCustomRoles)) {
    throw roleGovernanceError("Only an org admin can create logins with admin-level roles (org_admin, hr_ops, or custom roles with admin-level permissions).");
  }
}

/** True when the change would strip org_admin from the target. */
export function removesOrgAdmin(currentRoles: readonly string[], newRoles: readonly string[]): boolean {
  return currentRoles.includes("org_admin") && !newRoles.includes("org_admin");
}

/** `otherActiveOrgAdmins` = active org_admins excluding the target. */
export function assertNotLastOrgAdmin(otherActiveOrgAdmins: number): void {
  if (otherActiveOrgAdmins < 1) {
    throw roleGovernanceError("This is the last active org admin; it cannot be demoted or suspended.", 409);
  }
}
