/**
 * Documented list of permission codes that API routes enforce with
 * @RequiresPermission(code) (see auth/decorators/requires-permission.decorator.ts).
 *
 * Semantics (unchanged, implemented by RoleCatalogRepository.hasPermission):
 *  - A tenant that has NEVER created a PermissionDefinition with the code is not
 *    governed: the route behaves exactly as before (fails open — only @Roles()).
 *  - Once the tenant creates the code, only roles (User.roles matched against
 *    RoleDefinition.code) linked to it may call the route. Defined-but-unlinked
 *    means nobody, including org_admin, until a role is linked.
 *
 * `adminTier` marks permissions that effectively hand out admin powers. A custom
 * role linked to one of these is treated as admin tier by role-policy.ts: only an
 * org_admin may assign it. The web Permissions page offers this list as suggestions
 * (GET security/role-catalog/permission-suggestions).
 *
 * Adding a route-level @RequiresPermission? Add the code here — a unit test
 * (permission-catalog.spec.ts) fails when a controller uses a code not listed.
 */
export interface SuggestedPermission {
  code: string;
  name: string;
  category: string;
  description: string;
  /** What the code gates, in plain words (shown in the web UI as "Enforced: ..."). */
  enforces: string;
  adminTier?: boolean;
}

export const SUGGESTED_PERMISSIONS: readonly SuggestedPermission[] = [
  { code: "leave.approve", name: "Approve leave", category: "Leave", description: "Approve a leave request.", enforces: "approving a leave request" },
  { code: "expense.approve", name: "Approve expense claim", category: "Expense", description: "Approve an employee expense claim.", enforces: "approving an expense claim" },
  { code: "payroll.run.approve", name: "Approve payroll run", category: "Payroll", description: "Approve a payroll run for payment.", enforces: "approving a payroll run" },
  { code: "payroll.bank-file.generate", name: "Generate bank file", category: "Payroll", description: "Download the bank payment file for a payroll run.", enforces: "generating the payroll bank file" },
  { code: "salary.revision.approve", name: "Approve salary revision", category: "Compensation", description: "Approve a salary revision.", enforces: "approving a salary revision" },
  { code: "compensation.plan.approve", name: "Approve compensation plan items", category: "Compensation", description: "Approve compensation-planning items and payout items.", enforces: "approving compensation-planning and payout items" },
  { code: "compensation.plan.publish", name: "Publish compensation plan", category: "Compensation", description: "Apply approved compensation items to employees and post payout items.", enforces: "applying/posting approved compensation-planning items" },
  { code: "fnf.approve", name: "Approve F&F settlement", category: "Exit", description: "Approve a full-and-final settlement case.", enforces: "approving a full-and-final settlement" },
  { code: "fnf.release", name: "Release F&F settlement", category: "Exit", description: "Release a full-and-final settlement for payment.", enforces: "releasing a full-and-final settlement" },
  { code: "recruitment.offer.approve", name: "Approve job offer", category: "Recruitment", description: "Approve a job offer before it is issued.", enforces: "approving a job offer" },
  { code: "recruitment.requisition.approve", name: "Approve requisition", category: "Recruitment", description: "Approve a hiring requisition.", enforces: "approving a recruitment requisition" },
  { code: "document.template.edit", name: "Edit document templates", category: "Documents", description: "Create or change letter/document templates.", enforces: "creating or editing document templates" },
  { code: "user.roles.change", name: "Change user roles", category: "Security", description: "Assign or remove roles on login users.", enforces: "changing the roles of a login user", adminTier: true },
  { code: "backup.restore", name: "Restore a backup", category: "Operations", description: "Restore tenant data from a backup.", enforces: "restoring a backup", adminTier: true },
];

export const ENFORCED_PERMISSION_CODES: readonly string[] = SUGGESTED_PERMISSIONS.map((p) => p.code);

export const ADMIN_TIER_PERMISSION_CODES: readonly string[] = SUGGESTED_PERMISSIONS.filter((p) => p.adminTier).map((p) => p.code);

/** Free-text permission categories that also mark a permission as admin tier (tenant-defined permissions have a free `category`). */
export const ADMIN_TIER_PERMISSION_CATEGORIES: readonly string[] = ["admin", "administration"];

export function isAdminTierPermission(permission: { code: string; category: string }): boolean {
  return ADMIN_TIER_PERMISSION_CODES.includes(permission.code) || ADMIN_TIER_PERMISSION_CATEGORIES.includes(permission.category.trim().toLowerCase());
}
