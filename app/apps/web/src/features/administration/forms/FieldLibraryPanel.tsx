import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorBanner, Field, fieldErrorsOf, PrimaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import { CUSTOM_FIELD_TYPES, ENTITY_TYPE_LABELS, createCustomField, listCustomFields, type CustomFieldType } from "../../../lib/api/dynamic-forms";

/** Reusable custom field definitions for one entity type. Definitions are immutable once created; place them on forms to use them. */
export function FieldLibraryPanel({ entityType: ENTITY }: { entityType: string }) {
  const fields = useQuery({ queryKey: ["custom-fields", ENTITY], queryFn: () => listCustomFields(ENTITY) });
  const [adding, setAdding] = useState(false);
  return (
    <Card title={`Field Library${fields.data ? ` (${fields.data.length})` : ""}`} action={<PrimaryButton onClick={() => setAdding(true)}>+ New Field</PrimaryButton>}>
      <p className="mb-3 text-xs text-ink-muted">
        Applies to <strong>{ENTITY_TYPE_LABELS[ENTITY] ?? ENTITY}</strong> records. A field cannot be edited after
        creation — create a new one if the type needs to change.
      </p>
      {fields.isLoading && <p className="text-ink-faint">Loading fields…</p>}
      {fields.isError && <ErrorBanner error={fields.error} fallback="Could not load fields." />}
      {fields.data?.length === 0 && <p className="text-ink-faint">No custom fields yet. Create your first field, then add it to a form.</p>}
      {fields.data && fields.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Label</th>
                <th className="px-3 py-2 font-medium">Key</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Required</th>
                <th className="px-3 py-2 font-medium">Options</th>
              </tr>
            </thead>
            <tbody>
              {fields.data.map((f) => (
                <tr key={f.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2.5 font-medium">{f.label}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{f.fieldKey}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone="info">{f.fieldType}</Badge>
                  </td>
                  <td className="px-3 py-2.5">{f.isRequired ? <Badge tone="warning">Required</Badge> : <span className="text-ink-faint">Optional</span>}</td>
                  <td className="px-3 py-2.5 text-xs text-ink-muted">{f.options.length ? f.options.join(", ") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <CustomFieldModal entityType={ENTITY} onClose={() => setAdding(false)} />}
    </Card>
  );
}

export function CustomFieldModal({ entityType, onClose, onCreated }: { entityType: string; onClose: () => void; onCreated?: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState("");
  const [fieldKey, setFieldKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [fieldType, setFieldType] = useState<CustomFieldType>("Text");
  const [optionsText, setOptionsText] = useState("");
  const [isRequired, setIsRequired] = useState(false);

  const options = optionsText
    .split("\n")
    .map((o) => o.trim())
    .filter(Boolean);
  const keyValid = /^[a-z][a-z0-9_]*$/.test(fieldKey);
  const needsOptions = fieldType === "Select";

  const mutation = useMutation({
    mutationFn: () =>
      createCustomField({
        entityType,
        fieldKey,
        label: label.trim(),
        fieldType,
        options: needsOptions ? options : undefined,
        isRequired,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["custom-fields"] });
      onCreated?.(created.id);
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);

  return (
    <Modal title="New Custom Field" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <Field label="Label" error={fe.label}>
          <input
            required
            maxLength={120}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              if (!keyTouched) setFieldKey(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[0-9]+/, ""));
            }}
            placeholder="Blood group"
            className="input"
          />
        </Field>
        <Field
          label="Key"
          hint="Stable machine name: lowercase letters, digits and underscores."
          error={fe.fieldKey ?? (fieldKey && !keyValid ? "Start with a letter; only a–z, 0–9 and _." : undefined)}
        >
          <input
            required
            maxLength={60}
            value={fieldKey}
            onChange={(e) => {
              setKeyTouched(true);
              setFieldKey(e.target.value);
            }}
            className="input font-mono"
          />
        </Field>
        <Field label="Type" error={fe.fieldType}>
          <select value={fieldType} onChange={(e) => setFieldType(e.target.value as CustomFieldType)} className="input">
            {CUSTOM_FIELD_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        {needsOptions && (
          <Field label="Options (one per line)" error={fe.options}>
            <textarea rows={4} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder={"A+\nB+\nO-"} className="input" />
          </Field>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={isRequired} onChange={(e) => setIsRequired(e.target.checked)} />
          <span>Required by default</span>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!label.trim() || !keyValid || (needsOptions && options.length === 0) || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Creating…" : "Create Field"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
