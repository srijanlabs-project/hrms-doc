import type { ReactNode } from "react";
import { useAuth } from "../features/auth/AuthProvider";

/** Default admin audience for configuration screens (mirrors the API's @Roles("org_admin", "hr_ops")). */
export const ADMIN_ROLES = ["org_admin", "hr_ops"];

export function useHasRole(roles: string[] = ADMIN_ROLES): boolean {
  const { user } = useAuth();
  return roles.some((role) => user?.roles.includes(role));
}

/** Renders `children` only for the allowed roles; otherwise a plain restricted notice (the API enforces this too). */
export function AdminGate({ roles = ADMIN_ROLES, what, children }: { roles?: string[]; what: string; children: ReactNode }) {
  const allowed = useHasRole(roles);
  if (!allowed) {
    const label = roles.length === 1 && roles[0] === "org_admin" ? "Org Admin" : "HR Operations and Org Admin";
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-8 text-center text-ink-muted">
        {what} is restricted to {label} roles.
      </div>
    );
  }
  return <>{children}</>;
}
