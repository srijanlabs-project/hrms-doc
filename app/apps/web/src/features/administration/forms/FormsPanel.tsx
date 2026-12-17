import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ErrorBanner, Field, fieldErrorsOf, PrimaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import { createForm, ENTITY_TYPE_LABELS, listForms, updateForm, type FormDefinition } from "../../../lib/api/dynamic-forms";
import { FormEditor } from "./FormEditor";

/** Form list (left) + editor (right) for the chosen entity type (picked on the builder page). */
export function FormsPanel({ entityType, onOpenLibrary }: { entityType: string; onOpenLibrary: () => void }) {
  const forms = useQuery({ queryKey: ["forms", entityType], queryFn: () => listForms(entityType) });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<"new" | "edit" | null>(null);

  const selected = forms.data?.find((f) => f.id === selectedId) ?? forms.data?.[0];
  useEffect(() => {
    if (!selectedId && forms.data?.[0]) setSelectedId(forms.data[0].id);
  }, [forms.data, selectedId]);

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <Card title={`Forms${forms.data ? ` (${forms.data.length})` : ""}`} action={<PrimaryButton onClick={() => setModal("new")}>+ New Form</PrimaryButton>}>
        {forms.isLoading && <p className="text-ink-faint">Loading forms…</p>}
        {forms.isError && <ErrorBanner error={forms.error} fallback="Could not load forms." />}
        {forms.data?.length === 0 && <p className="text-ink-faint">No {ENTITY_TYPE_LABELS[entityType] ?? entityType} forms yet. Create one, then add fields from your library.</p>}
        <ul className="space-y-1">
          {forms.data?.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => setSelectedId(f.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left ${
                  selected?.id === f.id ? "bg-primary-soft text-primary" : "hover:bg-canvas"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{f.name}</span>
                  <span className="block text-xs text-ink-faint">{f.entityType}</span>
                </span>
                <Badge tone={f.status === "Published" ? "positive" : "neutral"}>{f.status}</Badge>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {selected ? (
        <FormEditor formId={selected.id} onEditMeta={() => setModal("edit")} onDeleted={() => setSelectedId(null)} onOpenLibrary={onOpenLibrary} />
      ) : (
        <Card>
          <p className="text-ink-faint">{forms.isLoading ? "Loading…" : "Select or create a form to start building."}</p>
        </Card>
      )}

      {modal === "new" && <FormMetaModal entityType={entityType} onClose={() => setModal(null)} onSaved={(f) => setSelectedId(f.id)} />}
      {modal === "edit" && selected && <FormMetaModal entityType={entityType} form={selected} onClose={() => setModal(null)} />}
    </div>
  );
}

function FormMetaModal({
  entityType,
  form,
  onClose,
  onSaved,
}: {
  entityType: string;
  form?: FormDefinition;
  onClose: () => void;
  onSaved?: (f: FormDefinition) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(form?.name ?? "");
  const [description, setDescription] = useState(form?.description ?? "");
  const mutation = useMutation({
    mutationFn: () =>
      form
        ? updateForm(form.id, { name: name.trim(), description: description.trim() })
        : createForm({ entityType, name: name.trim(), description: description.trim() || undefined }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      void queryClient.invalidateQueries({ queryKey: ["form", saved.id] });
      onSaved?.(saved);
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);
  return (
    <Modal title={form ? "Edit Form" : "New Form"} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <Field label="Applies to">
          <input disabled value={ENTITY_TYPE_LABELS[entityType] ?? entityType} className="input bg-canvas text-ink-muted" />
        </Field>
        <Field label="Name" error={fe.name}>
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={`${ENTITY_TYPE_LABELS[entityType] ?? entityType} details`} className="input" />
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
            disabled={!name.trim() || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : form ? "Save Changes" : "Create Form"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
