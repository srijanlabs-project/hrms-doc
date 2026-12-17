import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { ApiError } from "../../lib/api/http";
import {
  provisionLogin,
  roleLabel,
  updateUserRoles,
  type AssignableRole,
  type AssignableRoleOption,
  type EmployeeAccessRow,
} from "../../lib/api/user-access";

export function UserAccessRow({
  row,
  roleOptions,
  canGrantAdminTier,
}: {
  row: EmployeeAccessRow;
  roleOptions: AssignableRoleOption[];
  canGrantAdminTier: boolean;
}) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<AssignableRole>(row.user?.roles[0] ?? "employee");
  const currentRole = row.user?.roles[0];
  // Options for the select: everything assignable, plus the role the user already holds even if it was since removed from the catalog.
  const options = roleOptions.filter((o) => canGrantAdminTier || !o.adminTier || o.code === currentRole);
  if (currentRole && !options.some((o) => o.code === currentRole)) options.push({ code: currentRole, name: roleLabel(currentRole), builtIn: false, adminTier: false });
  // An admin-tier user can only be edited by an org admin (the API enforces it too).
  const lockedForViewer = !canGrantAdminTier && !!row.user && !!roleOptions.find((o) => row.user!.roles.includes(o.code) && o.adminTier);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["user-access"] });
  const create = useMutation({ mutationFn: () => provisionLogin(row.employeeId, [role]), onSuccess: invalidate });
  const changeRole = useMutation({
    mutationFn: (next: AssignableRole) => updateUserRoles(row.user!.id, [next]),
    onSuccess: invalidate,
  });
  const error = [create.error, changeRole.error].find((e) => e instanceof ApiError) as ApiError | undefined;

  const canCreate = !row.user && !!row.personalEmail && row.status !== "Separated";

  return (
    <li className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="font-medium">{row.legalName}</span>{" "}
          <span className="text-xs text-ink-faint">{row.employeeCode}</span>
          <span className="block truncate text-xs text-ink-faint">
            {row.personalEmail ?? "No email on record"}
            {row.departmentName ? ` · ${row.departmentName}` : ""}
          </span>
        </span>

        <div className="flex shrink-0 items-center gap-2">
          {row.user ? (
            <>
              <Badge tone="positive">Has login</Badge>
              <select
                value={role}
                disabled={lockedForViewer || changeRole.isPending}
                title={lockedForViewer ? "Only an org admin can change admin-level roles." : undefined}
                onChange={(e) => {
                  const next = e.target.value as AssignableRole;
                  setRole(next);
                  changeRole.mutate(next, { onError: () => setRole(currentRole ?? "employee") });
                }}
                className="input w-44 text-xs"
                aria-label={`Role for ${row.legalName}`}
              >
                {options.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                    {r.builtIn ? "" : " (custom)"}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <Badge tone={canCreate ? "warning" : "neutral"}>No login</Badge>
              {canCreate && (
                <>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as AssignableRole)}
                    className="input w-44 text-xs"
                    aria-label={`Role for ${row.legalName}`}
                  >
                    {options.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                        {r.builtIn ? "" : " (custom)"}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => create.mutate()}
                    disabled={create.isPending}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                  >
                    {create.isPending ? "Creating…" : "Create Login"}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      {error && <p className="mt-2 rounded-lg bg-negative-soft px-3 py-1.5 text-xs text-negative">{error.message}</p>}
    </li>
  );
}
