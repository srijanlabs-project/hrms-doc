/** Fields on an Employee record that are personal rather than work data. */
export const PERSONAL_FIELDS = ["personalEmail", "mobileNumber", "dateOfBirth", "alumniContactEmail"] as const;

/**
 * Employment-sensitive fields (exit, contract term, pay grade) — same audience
 * as the personal fields. The org chart / directory only need name,
 * designation, department and work contact, none of which are listed here.
 */
export const SENSITIVE_EMPLOYMENT_FIELDS = ["exitReason", "lastWorkingDay", "contractEndDate", "alumniOptIn", "gradeId"] as const;

const HR_ROLES = ["org_admin", "hr_ops"];

export interface Viewer {
  roles: string[];
  /** The caller's own Employee.id, if their login is linked to one. */
  employeeId: string | null;
}

/**
 * Who may see an employee's personal contact details and date of birth: HR,
 * the employee themself, and their direct manager. Everyone else (any other
 * colleague hitting the directory-style list) gets work data only.
 */
export function canSeePersonalData(viewer: Viewer, employee: { id: string; managerId: string | null }): boolean {
  if (viewer.roles.some((r) => HR_ROLES.includes(r))) return true;
  if (!viewer.employeeId) return false;
  return employee.id === viewer.employeeId || employee.managerId === viewer.employeeId;
}

export function redactPersonalData<T extends { id: string; managerId: string | null }>(viewer: Viewer, employee: T): T {
  if (canSeePersonalData(viewer, employee)) return employee;
  const copy = { ...employee } as Record<string, unknown>;
  for (const field of [...PERSONAL_FIELDS, ...SENSITIVE_EMPLOYMENT_FIELDS]) {
    if (field in copy) copy[field] = null;
  }
  return copy as T;
}
