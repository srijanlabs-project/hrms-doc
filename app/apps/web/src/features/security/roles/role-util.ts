/**
 * Permission codes that API routes actually check with @RequiresPermission() today
 * (grep RequiresPermission in apps/api/src: leave-request.controller, payroll-run.controller).
 * Defining one of these codes switches enforcement ON for that action in this tenant.
 */
export const ENFORCED_PERMISSIONS: Record<string, string> = {
  "leave.approve": "approving or rejecting a leave request",
  "payroll.run.approve": "approving a payroll run",
};

/** The four login roles that can actually be assigned to users (User Access). Custom catalog roles cannot be held by a login yet. */
export const LOGIN_ROLE_CODES = ["employee", "manager", "hr_ops", "org_admin"];

export const CODE_PATTERN = /^[a-z][a-z0-9_.-]*$/;

export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}
