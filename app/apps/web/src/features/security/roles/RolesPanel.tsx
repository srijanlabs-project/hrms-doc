import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ConfirmBody, DangerButton, ErrorBanner, PrimaryButton, SecondaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import {
  createRoleDefinition,
  deleteRoleDefinition,
  linkRolePermission,
  listPermissionDefinitions,
  listRoleDefinitions,
  unlinkRolePermission,
  type PermissionDefinition,
  type RoleDefinition,
} from "../../../lib/api/role-catalog";
import { listUserAccess, ROLE_LABELS, type AssignableRole } from "../../../lib/api/user-access";
import { RoleFormModal } from "./RoleFormModal";
import { groupBy, usePermissionSuggestions } from "./role-util";

const BUILT_INS: { code: string; name: string; description: string }[] = [
  { code: "employee", name: "Employee", description: "Self-service access for every employee." },
  { code: "manager", name: "Manager", description: "Approves requests for their reporting line." },
  { code: "hr_ops", name: "HR", description: "HR operations: people, payroll, recruitment administration." },
  { code: "org_admin", name: "Company Org Admin", description: "Full company administration." },
];

/** Roles list + detail: edit, toggle permissions (applied immediately), see who holds the role. */
export function RolesPanel() {
  const queryClient = useQueryClient();
  const roles = useQuery({ queryKey: ["role-catalog", "roles"], queryFn: listRoleDefinitions });
  const permissions = useQuery({ queryKey: ["role-catalog", "permissions"], queryFn: listPermissionDefinitions });
  const access = useQuery({ queryKey: ["user-access"], queryFn: listUserAccess });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<"new" | "edit" | "delete" | null>(null);

  const selected = roles.data?.find((r) => r.id === selectedId) ?? roles.data?.[0];
  useEffect(() => {
    if (!selectedId && roles.data?.[0]) setSelectedId(roles.data[0].id);
  }, [roles.data, selectedId]);

  const holders = useMemo(() => {
    const map = new Map<string, { name: string; email: string }[]>();
    for (const row of access.data ?? []) {
      for (const code of row.user?.roles ?? []) {
        map.set(code, [...(map.get(code) ?? []), { name: row.legalName, email: row.user!.email }]);
      }
    }
    return map;
  }, [access.data]);

  const seed = useMutation({
    mutationFn: async () => {
      const existing = new Set((roles.data ?? []).map((r) => r.code));
      for (const r of BUILT_INS.filter((b) => !existing.has(b.code))) {
        await createRoleDefinition({ ...r, isSystemRole: true });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["role-catalog"] }),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <Card title={`Roles${roles.data ? ` (${roles.data.length})` : ""}`} action={<PrimaryButton onClick={() => setModal("new")}>+ Add Role</PrimaryButton>}>
        {roles.isLoading && <p className="text-ink-faint">Loading roles…</p>}
        {roles.isError && <ErrorBanner error={roles.error} fallback="Could not load roles." />}
        <ul className="space-y-1">
          {roles.data?.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left ${
                  selected?.id === r.id ? "bg-primary-soft text-primary" : "hover:bg-canvas"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate font-mono text-xs text-ink-faint">{r.code}</span>
                </span>
                <Badge tone={r.isSystemRole ? "info" : "neutral"}>{r.permissionLinks.length} perm</Badge>
              </button>
            </li>
          ))}
        </ul>
        {roles.data?.length === 0 && (
          <div className="space-y-3 text-ink-muted">
            <p>No roles in the catalog yet. Start by adding the four built-in login roles, then link permissions to them.</p>
            <SecondaryButton onClick={() => seed.mutate()} disabled={seed.isPending}>
              {seed.isPending ? "Adding…" : "Add built-in roles"}
            </SecondaryButton>
            <ErrorBanner error={seed.error} />
          </div>
        )}
      </Card>

      {selected ? (
        <RoleDetail
          role={selected}
          allPermissions={permissions.data ?? []}
          holders={holders.get(selected.code) ?? []}
          holdersLoading={access.isLoading}
          holdersError={access.isError}
          onEdit={() => setModal("edit")}
          onDelete={() => setModal("delete")}
        />
      ) : (
        <Card>
          <p className="text-ink-faint">{roles.isLoading ? "Loading…" : "Select or create a role to manage its permissions."}</p>
        </Card>
      )}

      {modal === "new" && <RoleFormModal onClose={() => setModal(null)} onSaved={(r) => setSelectedId(r.id)} />}
      {modal === "edit" && selected && <RoleFormModal role={selected} onClose={() => setModal(null)} />}
      {modal === "delete" && selected && <DeleteRoleModal role={selected} onClose={() => setModal(null)} onDeleted={() => setSelectedId(null)} />}
    </div>
  );
}

function RoleDetail({
  role,
  allPermissions,
  holders,
  holdersLoading,
  holdersError,
  onEdit,
  onDelete,
}: {
  role: RoleDefinition;
  allPermissions: PermissionDefinition[];
  holders: { name: string; email: string }[];
  holdersLoading: boolean;
  holdersError: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const linked = new Set(role.permissionLinks.map((l) => l.permission.id));
  const toggle = useMutation({
    mutationFn: ({ permissionId, on }: { permissionId: string; on: boolean }) =>
      on ? linkRolePermission(role.id, permissionId) : unlinkRolePermission(role.id, permissionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["role-catalog", "roles"] }),
  });
  const { enforced: ENFORCED_PERMISSIONS, suggestions } = usePermissionSuggestions();
  const grouped = groupBy(allPermissions, (p) => p.category);
  const roleLabel = ROLE_LABELS[role.code as AssignableRole];
  const builtIn = role.code in ROLE_LABELS;
  const adminTierLinks = role.permissionLinks.filter((l) => suggestions.some((s) => s.adminTier && s.code === l.permission.code));

  return (
    <div className="min-w-0 space-y-4">
      <Card
        title={role.name}
        action={
          <div className="flex gap-2">
            <SecondaryButton onClick={onEdit}>Edit</SecondaryButton>
            {!role.isSystemRole && <DangerButton onClick={onDelete}>Delete</DangerButton>}
          </div>
        }
      >
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-ink-muted">Code</dt>
            <dd className="font-mono">{role.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Type</dt>
            <dd>{role.isSystemRole ? <Badge tone="info">System role</Badge> : <Badge>Custom role</Badge>}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-ink-muted">Login role</dt>
            <dd>
              <Badge tone="positive">Assignable{roleLabel ? ` · ${roleLabel}` : " · custom"}</Badge>
            </dd>
          </div>
        </dl>
        {role.description && <p className="mt-3 text-ink-muted">{role.description}</p>}
        {!builtIn && (
          <p className="mt-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-ink-muted">
            Give this role to people under User Access. Linked permissions take effect only for actions the API enforces (marked “enforced”); other
            permissions document intent. Existing built-in access (for example HR-only screens) is not granted by a custom role.
            {adminTierLinks.length > 0 && (
              <>
                {" "}
                <strong className="text-warning">Admin tier:</strong> this role is linked to {adminTierLinks.map((l) => l.permission.code).join(", ")}, so only an org
                admin can assign it.
              </>
            )}
          </p>
        )}
      </Card>

      <Card title={`Permissions (${linked.size} of ${allPermissions.length})`}>
        <ErrorBanner error={toggle.error} />
        {allPermissions.length === 0 && <p className="text-ink-faint">No permissions defined yet — add some on the Permissions tab.</p>}
        <div className="space-y-4">
          {grouped.map(([category, perms]) => (
            <fieldset key={category}>
              <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{category}</legend>
              <ul className="grid gap-1 sm:grid-cols-2">
                {perms.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-canvas">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={linked.has(p.id)}
                        disabled={toggle.isPending}
                        onChange={(e) => toggle.mutate({ permissionId: p.id, on: e.target.checked })}
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">{p.name}</span>
                        <span className="block break-all font-mono text-xs text-ink-faint">
                          {p.code}
                          {ENFORCED_PERMISSIONS[p.code] && <span className="ml-1 font-sans font-semibold text-warning">· enforced</span>}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ))}
        </div>
      </Card>

      <Card title={`Users with this role (${holders.length})`}>
        {holdersLoading && <p className="text-ink-faint">Loading…</p>}
        {holdersError && <p className="text-negative">Could not load users.</p>}
        {!holdersLoading && !holdersError && holders.length === 0 && (
          <p className="text-ink-faint">No logins currently hold this role.</p>
        )}
        <ul className="grid gap-1 sm:grid-cols-2">
          {holders.slice(0, 50).map((h) => (
            <li key={h.email} className="rounded-lg border border-border px-3 py-2">
              <span className="block font-medium">{h.name}</span>
              <span className="block break-all text-xs text-ink-faint">{h.email}</span>
            </li>
          ))}
        </ul>
        {holders.length > 50 && <p className="mt-2 text-xs text-ink-faint">Showing first 50 of {holders.length}. Manage assignments under User Access.</p>}
      </Card>
    </div>
  );
}

function DeleteRoleModal({ role, onClose, onDeleted }: { role: RoleDefinition; onClose: () => void; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteRoleDefinition(role.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["role-catalog"] });
      onDeleted();
      onClose();
    },
  });
  return (
    <Modal title="Delete role" onClose={onClose}>
      <ConfirmBody
        confirmLabel="Delete role"
        busy={mutation.isPending}
        error={mutation.error}
        onConfirm={() => mutation.mutate()}
        onCancel={onClose}
        message={
          <>
            Delete <strong>{role.name}</strong> (<span className="font-mono">{role.code}</span>)? Its {role.permissionLinks.length} permission link(s) are
            removed too. Permissions themselves are kept. This cannot be undone.
          </>
        }
      />
    </Modal>
  );
}
