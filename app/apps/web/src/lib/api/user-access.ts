import { apiRequest } from "./http";

export const ASSIGNABLE_ROLES = ["employee", "manager", "hr_ops", "org_admin"] as const;
/** A role code: one of the built-ins, or a custom role defined in Roles & Permissions. */
export type AssignableRole = string;

export const ROLE_LABELS: Record<string, string> = {
  employee: "Employee",
  manager: "Manager",
  hr_ops: "HR",
  org_admin: "Company Org Admin",
};

export interface AssignableRoleOption {
  code: string;
  name: string;
  builtIn: boolean;
  /** Admin tier: only an org admin may assign it. */
  adminTier: boolean;
  description?: string | null;
}

/** Built-in roles plus the custom roles from the role catalog. */
export function listAssignableRoles(): Promise<AssignableRoleOption[]> {
  return apiRequest("/people/user-access/assignable-roles");
}

/** Falls back to the raw code so a role that was since removed from the catalog is still shown. */
export function roleLabel(code: string, options?: AssignableRoleOption[]): string {
  return options?.find((o) => o.code === code)?.name ?? ROLE_LABELS[code] ?? code;
}

export interface EmployeeAccessRow {
  employeeId: string;
  employeeCode: string;
  legalName: string;
  personalEmail: string | null;
  status: string;
  departmentName: string | null;
  user: { id: string; email: string; roles: string[]; status: string } | null;
}

export type ProvisionSkipReason = "AlreadyHasLogin" | "NoPersonalEmail" | "EmailAlreadyUsed" | "NotActive";

export const SKIP_REASON_LABELS: Record<ProvisionSkipReason, string> = {
  AlreadyHasLogin: "Already has a login",
  NoPersonalEmail: "No email on the employee record",
  EmailAlreadyUsed: "That email already signs in as someone else",
  NotActive: "Employee has exited",
};

export interface ProvisionResult {
  employeeId: string;
  employeeCode: string;
  legalName: string;
  created: boolean;
  email?: string;
  skipReason?: ProvisionSkipReason;
}

export function listUserAccess(): Promise<EmployeeAccessRow[]> {
  return apiRequest("/people/user-access");
}

/** Creates logins for every employee that doesn't have one. Idempotent — safe to re-run after fixing the rows it skipped. */
export function provisionMissingLogins(roles?: AssignableRole[]): Promise<{
  created: number;
  skipped: number;
  results: ProvisionResult[];
}> {
  return apiRequest("/people/user-access/provision-missing", { method: "POST", body: JSON.stringify({ roles }) });
}

export function provisionLogin(employeeId: string, roles?: AssignableRole[]): Promise<ProvisionResult> {
  return apiRequest(`/people/user-access/employees/${employeeId}`, {
    method: "POST",
    body: JSON.stringify({ roles }),
  });
}

export function updateUserRoles(userId: string, roles: AssignableRole[]): Promise<{ id: string; roles: string[] }> {
  return apiRequest(`/people/user-access/users/${userId}/roles`, {
    method: "PATCH",
    body: JSON.stringify({ roles }),
  });
}
