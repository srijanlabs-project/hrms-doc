import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ConfirmBody, ErrorBanner, PrimaryButton, SecondaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import {
  deletePermissionDefinition,
  listPermissionDefinitions,
  listRoleDefinitions,
  type PermissionDefinition,
} from "../../../lib/api/role-catalog";
import { PermissionFormModal } from "./PermissionFormModal";
import { ENFORCED_PERMISSIONS, groupBy } from "./role-util";

/** The permission catalog: grouped by category, searchable, with enforcement and role-usage shown per row. */
export function PermissionsPanel() {
  const permissions = useQuery({ queryKey: ["role-catalog", "permissions"], queryFn: listPermissionDefinitions });
  const roles = useQuery({ queryKey: ["role-catalog", "roles"], queryFn: listRoleDefinitions });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<PermissionDefinition | "new" | null>(null);
  const [deleting, setDeleting] = useState<PermissionDefinition | null>(null);

  const usage = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const role of roles.data ?? []) {
      for (const link of role.permissionLinks) {
        map.set(link.permission.id, [...(map.get(link.permission.id) ?? []), role.name]);
      }
    }
    return map;
  }, [roles.data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = permissions.data ?? [];
    return term
      ? rows.filter((p) => [p.code, p.name, p.category, p.description ?? ""].some((v) => v.toLowerCase().includes(term)))
      : rows;
  }, [permissions.data, search]);

  const categories = useMemo(() => [...new Set((permissions.data ?? []).map((p) => p.category))].sort(), [permissions.data]);
  const missingEnforced = Object.keys(ENFORCED_PERMISSIONS).filter((code) => !(permissions.data ?? []).some((p) => p.code === code));

  return (
    <div className="space-y-4">
      <div className="rounded-(--radius-card) border border-border bg-surface p-4 text-ink-muted">
        <p className="font-semibold text-ink">How permissions take effect</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Most permissions are a <strong>reference catalog</strong>: they document who should be able to do what, but routes do not check them.
          </li>
          <li>
            A few API actions are <strong>enforced by code</strong> ({Object.keys(ENFORCED_PERMISSIONS).join(", ")}). Until you define that exact code,
            the action works as normal for its usual roles. Once defined, <strong>only roles linked to it</strong> may perform it.
          </li>
          <li>Deleting an enforced permission switches enforcement off again for that action.</li>
        </ul>
        {missingEnforced.length > 0 && (
          <p className="mt-2 text-xs text-ink-faint">Not yet governed here: {missingEnforced.join(", ")}.</p>
        )}
      </div>

      <Card
        title={`Permissions${permissions.data ? ` (${filtered.length}${filtered.length !== permissions.data.length ? ` of ${permissions.data.length}` : ""})` : ""}`}
        action={<PrimaryButton onClick={() => setEditing("new")}>+ Add Permission</PrimaryButton>}
      >
        <input
          aria-label="Filter permissions"
          placeholder="Filter by code, name or category…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input mb-3"
        />
        {permissions.isLoading && <p className="text-ink-faint">Loading permissions…</p>}
        {permissions.isError && <ErrorBanner error={permissions.error} fallback="Could not load permissions." />}
        {permissions.data?.length === 0 && <p className="text-ink-faint">No permissions defined yet. Add one to start building the catalog.</p>}
        {permissions.data && permissions.data.length > 0 && filtered.length === 0 && <p className="text-ink-faint">No permissions match “{search}”.</p>}

        <div className="space-y-5">
          {groupBy(filtered, (p) => p.category).map(([category, perms]) => (
            <section key={category}>
              <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{category}</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <tbody>
                    {perms.map((p) => {
                      const roleNames = usage.get(p.id) ?? [];
                      return (
                        <tr key={p.id} className="border-b border-border last:border-0">
                          <td className="px-3 py-2.5">
                            <span className="block font-medium">{p.name}</span>
                            <span className="block break-all font-mono text-xs text-ink-faint">{p.code}</span>
                            {p.description && <span className="mt-0.5 block text-xs text-ink-muted">{p.description}</span>}
                          </td>
                          <td className="px-3 py-2.5">
                            {ENFORCED_PERMISSIONS[p.code] ? (
                              <span title={`Enforced: ${ENFORCED_PERMISSIONS[p.code]}`}>
                                <Badge tone="warning">Enforced</Badge>
                              </span>
                            ) : (
                              <Badge>Reference</Badge>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-ink-muted">
                            {roleNames.length ? roleNames.join(", ") : <span className="text-ink-faint">No roles linked</span>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-2">
                              <SecondaryButton className="!px-2 !py-1" onClick={() => setEditing(p)}>
                                Edit
                              </SecondaryButton>
                              <SecondaryButton className="!px-2 !py-1 !text-negative" onClick={() => setDeleting(p)}>
                                Delete
                              </SecondaryButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </Card>

      {editing && (
        <PermissionFormModal permission={editing === "new" ? undefined : editing} categories={categories} onClose={() => setEditing(null)} />
      )}
      {deleting && <DeletePermissionModal permission={deleting} roleNames={usage.get(deleting.id) ?? []} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function DeletePermissionModal({ permission, roleNames, onClose }: { permission: PermissionDefinition; roleNames: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deletePermissionDefinition(permission.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["role-catalog"] });
      onClose();
    },
  });
  const enforced = ENFORCED_PERMISSIONS[permission.code];
  return (
    <Modal title="Delete permission" onClose={onClose}>
      <ConfirmBody
        confirmLabel="Delete permission"
        busy={mutation.isPending}
        error={mutation.error}
        onConfirm={() => mutation.mutate()}
        onCancel={onClose}
        message={
          <div className="space-y-2">
            <p>
              Delete <strong>{permission.name}</strong> (<span className="font-mono">{permission.code}</span>)?
            </p>
            {roleNames.length > 0 && <p>It will be removed from: {roleNames.join(", ")}.</p>}
            {enforced && (
              <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">
                This permission is enforced by the API ({enforced}). Deleting it switches enforcement off: that action goes back to the standard role
                check only.
              </p>
            )}
            <p>This cannot be undone.</p>
          </div>
        }
      />
    </Modal>
  );
}
