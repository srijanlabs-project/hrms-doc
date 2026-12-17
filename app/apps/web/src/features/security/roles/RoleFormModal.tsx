import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBanner, Field, fieldErrorsOf } from "../../../components/FormBits";
import { Modal } from "../../../components/ui/Modal";
import { createRoleDefinition, updateRoleDefinition, type RoleDefinition } from "../../../lib/api/role-catalog";
import { CODE_PATTERN } from "./role-util";

/** Create (no `role`) or edit a role. The code is fixed after creation (it must keep matching User.roles). */
export function RoleFormModal({ role, onClose, onSaved }: { role?: RoleDefinition; onClose: () => void; onSaved?: (r: RoleDefinition) => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(role?.code ?? "");
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const codeValid = CODE_PATTERN.test(code);

  const mutation = useMutation({
    mutationFn: () =>
      role
        ? updateRoleDefinition(role.id, { name: name.trim(), description: description.trim() })
        : createRoleDefinition({ code: code.trim(), name: name.trim(), description: description.trim() || undefined }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["role-catalog"] });
      onSaved?.(saved);
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);

  return (
    <Modal title={role ? `Edit role — ${role.code}` : "Add Custom Role"} onClose={onClose}>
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
          hint="Machine name, e.g. payroll_auditor. Cannot be changed later."
        >
          <input
            required
            maxLength={60}
            value={code}
            disabled={!!role}
            onChange={(e) => setCode(e.target.value.trim())}
            className="input font-mono disabled:bg-canvas disabled:text-ink-muted"
          />
        </Field>
        <Field label="Name" error={fe.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </Field>
        <Field label="Description (optional)" error={fe.description}>
          <textarea maxLength={500} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input" />
        </Field>
        {!role && (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            Custom roles can be given to users under User Access. A custom role linked to admin-tier permissions can only be assigned by an org admin;
            a role that users still hold cannot be deleted.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || (!role && !codeValid) || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : role ? "Save Changes" : "Create Role"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
