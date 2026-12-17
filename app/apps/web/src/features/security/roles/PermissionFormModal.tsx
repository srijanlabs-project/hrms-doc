import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBanner, Field, fieldErrorsOf } from "../../../components/FormBits";
import { Modal } from "../../../components/ui/Modal";
import { createPermissionDefinition, updatePermissionDefinition, type PermissionDefinition, type SuggestedPermission } from "../../../lib/api/role-catalog";
import { CODE_PATTERN, usePermissionSuggestions } from "./role-util";

/** Create (no `permission`) or edit a permission. The code is fixed after creation because enforced routes look it up by code. */
export function PermissionFormModal({
  permission,
  prefill,
  categories,
  onClose,
}: {
  permission?: PermissionDefinition;
  /** A suggested enforced permission to start from (create mode only). */
  prefill?: SuggestedPermission;
  categories: string[];
  onClose: () => void;
}) {
  const { enforced: ENFORCED_PERMISSIONS } = usePermissionSuggestions();
  const queryClient = useQueryClient();
  const [code, setCode] = useState(permission?.code ?? prefill?.code ?? "");
  const [name, setName] = useState(permission?.name ?? prefill?.name ?? "");
  const [category, setCategory] = useState(permission?.category ?? prefill?.category ?? "");
  const [description, setDescription] = useState(permission?.description ?? prefill?.description ?? "");

  const codeValid = CODE_PATTERN.test(code);
  const enforcedWhat = ENFORCED_PERMISSIONS[code];

  const mutation = useMutation({
    mutationFn: () =>
      permission
        ? updatePermissionDefinition(permission.id, { name: name.trim(), category: category.trim(), description: description.trim() })
        : createPermissionDefinition({ code: code.trim(), name: name.trim(), category: category.trim(), description: description.trim() || undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["role-catalog"] });
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);
  const canSubmit = name.trim() && category.trim() && (permission || (code && codeValid));

  return (
    <Modal title={permission ? `Edit permission — ${permission.code}` : "Add Permission"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <Field
          label="Code"
          error={fe.code ?? (code && !codeValid ? "Lowercase letters, digits, dots, dashes or underscores; start with a letter." : undefined)}
          hint="Dot-namespaced, e.g. leave.approve. Cannot be changed later."
        >
          <input
            required
            maxLength={120}
            value={code}
            disabled={!!permission}
            onChange={(e) => setCode(e.target.value.trim())}
            placeholder="payroll.run.approve"
            className="input font-mono disabled:bg-canvas disabled:text-ink-muted"
          />
        </Field>
        {!permission && enforcedWhat && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            This code is enforced by the API ({enforcedWhat}). Once it exists, <strong>only roles linked to it</strong> can do that — until you link a
            role, nobody (including Org Admin) can. Link the roles right after creating it.
          </p>
        )}
        <Field label="Name" error={fe.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Approve payroll run" className="input" />
        </Field>
        <Field label="Category" error={fe.category} hint="A free tag used to group permissions, e.g. Leave, Payroll, Security.">
          <input required maxLength={60} list="perm-categories" value={category} onChange={(e) => setCategory(e.target.value)} className="input" />
          <datalist id="perm-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Description (optional)" error={fe.description}>
          <textarea maxLength={500} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : permission ? "Save Changes" : "Create Permission"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
