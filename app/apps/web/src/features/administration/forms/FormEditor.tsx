import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmBody, DangerButton, ErrorBanner, PrimaryButton, SecondaryButton, TabStrip } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import {
  addFormField,
  deleteForm,
  getForm,
  listCustomFields,
  publishForm,
  removeFormField,
  reorderFormFields,
  unpublishForm,
  updateFormField,
  type FormDefinitionDetail,
  type FormPlacement,
} from "../../../lib/api/dynamic-forms";
import { CustomFieldModal } from "./FieldLibraryPanel";
import { FormPreview } from "./FormPreview";

const VIEWS = ["Design", "Preview"] as const;

/** Design (add / reorder / section / required) and Preview for one form, plus publish and delete. */
export function FormEditor({
  formId,
  onEditMeta,
  onDeleted,
  onOpenLibrary,
}: {
  formId: string;
  onEditMeta: () => void;
  onDeleted: () => void;
  onOpenLibrary: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useQuery({ queryKey: ["form", formId], queryFn: () => getForm(formId) });
  const formEntityType = form.data?.entityType;
  const library = useQuery({ queryKey: ["custom-fields", formEntityType], queryFn: () => listCustomFields(formEntityType!), enabled: !!formEntityType });
  const [view, setView] = useState<(typeof VIEWS)[number]>("Design");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [creatingField, setCreatingField] = useState(false);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["form", formId] });
    void queryClient.invalidateQueries({ queryKey: ["forms"] });
  };
  const publish = useMutation({ mutationFn: (on: boolean) => (on ? publishForm(formId) : unpublishForm(formId)), onSuccess: refresh });
  const del = useMutation({
    mutationFn: () => deleteForm(formId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      onDeleted();
    },
  });

  if (form.isLoading) return <Card><p className="text-ink-faint">Loading form…</p></Card>;
  if (form.isError || !form.data) return <Card><ErrorBanner error={form.error} fallback="Could not load this form." /></Card>;

  const data = form.data;
  const locked = data.status === "Published";
  const used = new Set(data.placements.map((p) => p.customFieldDefinitionId));
  const available = (library.data ?? []).filter((f) => !used.has(f.id));

  return (
    <div className="min-w-0 space-y-4">
      <Card
        title={data.name}
        action={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={onEditMeta}>Edit details</SecondaryButton>
            {locked ? (
              <SecondaryButton onClick={() => publish.mutate(false)} disabled={publish.isPending}>
                Unpublish
              </SecondaryButton>
            ) : (
              <PrimaryButton onClick={() => publish.mutate(true)} disabled={publish.isPending || data.placements.length === 0} title={data.placements.length === 0 ? "Add at least one field first" : undefined}>
                {publish.isPending ? "Publishing…" : "Publish"}
              </PrimaryButton>
            )}
            <DangerButton onClick={() => setConfirmDelete(true)}>Delete</DangerButton>
          </div>
        }
      >
        <ErrorBanner error={publish.error} />
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={locked ? "positive" : "neutral"}>{data.status}</Badge>
          <Badge tone="info">{data.entityType}</Badge>
          <span className="text-ink-muted">{data.placements.length} field(s)</span>
          {data.publishedAt && <span className="text-xs text-ink-faint">Published {new Date(data.publishedAt).toLocaleString("en-IN")}</span>}
        </div>
        {data.description && <p className="mt-2 text-ink-muted">{data.description}</p>}
        {locked && (
          <p className="mt-3 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
            This form is published and its fields are locked. Unpublish it to make changes.
          </p>
        )}
      </Card>

      <TabStrip tabs={VIEWS} value={view} onChange={setView} />

      {view === "Preview" ? (
        <FormPreview form={data} />
      ) : (
        <>
          <PlacementList form={data} locked={locked} onChanged={refresh} />
          <Card
            title="Add fields"
            action={
              <div className="flex gap-2">
                <SecondaryButton onClick={() => setCreatingField(true)} disabled={locked}>
                  + New field
                </SecondaryButton>
                <SecondaryButton onClick={onOpenLibrary}>Field Library</SecondaryButton>
              </div>
            }
          >
            <AddFields form={data} available={available} libraryEmpty={(library.data?.length ?? 0) === 0} locked={locked} onAdded={refresh} />
          </Card>
        </>
      )}

      {confirmDelete && (
        <Modal title="Delete form" onClose={() => setConfirmDelete(false)}>
          <ConfirmBody
            confirmLabel="Delete form"
            busy={del.isPending}
            error={del.error}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => del.mutate()}
            message={
              <>
                Delete <strong>{data.name}</strong> and its {data.placements.length} field placement(s)? The fields stay in the Field Library. This cannot be
                undone.
              </>
            }
          />
        </Modal>
      )}
      {creatingField && (
        <CustomFieldModal
          entityType={data.entityType}
          onClose={() => setCreatingField(false)}
          onCreated={(id) => {
            void addFormField(formId, { customFieldDefinitionId: id, sortOrder: data.placements.length }).then(refresh);
          }}
        />
      )}
    </div>
  );
}

function PlacementList({ form, locked, onChanged }: { form: FormDefinitionDetail; locked: boolean; onChanged: () => void }) {
  const move = useMutation({
    mutationFn: ({ index, delta }: { index: number; delta: number }) => {
      const ids = form.placements.map((p) => p.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(index + delta, 0, moved);
      return reorderFormFields(form.id, ids);
    },
    onSuccess: onChanged,
  });
  const remove = useMutation({ mutationFn: (placementId: string) => removeFormField(form.id, placementId), onSuccess: onChanged });

  return (
    <Card title="Fields on this form">
      <ErrorBanner error={move.error ?? remove.error} />
      {form.placements.length === 0 && <p className="text-ink-faint">This form is empty. Add fields below.</p>}
      <ol className="space-y-2">
        {form.placements.map((p, index) => (
          <li key={p.id} className="rounded-lg border border-border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="mr-2 text-xs font-semibold text-ink-faint">{index + 1}</span>
                <span className="font-medium">{p.customFieldDefinition.label}</span>
                <span className="ml-2 font-mono text-xs text-ink-faint">{p.customFieldDefinition.fieldKey}</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge tone="info">{p.customFieldDefinition.fieldType}</Badge>
                  {effectiveRequired(p) && <Badge tone="warning">Required</Badge>}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconBtn label="Move up" disabled={locked || index === 0 || move.isPending} onClick={() => move.mutate({ index, delta: -1 })}>
                  <ArrowUp className="h-4 w-4" />
                </IconBtn>
                <IconBtn
                  label="Move down"
                  disabled={locked || index === form.placements.length - 1 || move.isPending}
                  onClick={() => move.mutate({ index, delta: 1 })}
                >
                  <ArrowDown className="h-4 w-4" />
                </IconBtn>
                <IconBtn label="Remove from form" disabled={locked || remove.isPending} onClick={() => remove.mutate(p.id)} danger>
                  <Trash2 className="h-4 w-4" />
                </IconBtn>
              </div>
            </div>
            <PlacementSettings formId={form.id} placement={p} locked={locked} onChanged={onChanged} />
          </li>
        ))}
      </ol>
    </Card>
  );
}

function effectiveRequired(p: FormPlacement): boolean {
  return p.isRequiredOverride ?? p.customFieldDefinition.isRequired;
}

function PlacementSettings({ formId, placement, locked, onChanged }: { formId: string; placement: FormPlacement; locked: boolean; onChanged: () => void }) {
  const [section, setSection] = useState(placement.sectionLabel ?? "");
  const update = useMutation({
    mutationFn: (input: { sectionLabel?: string; isRequiredOverride?: boolean | null }) => updateFormField(formId, placement.id, input),
    onSuccess: onChanged,
  });
  const requiredValue = placement.isRequiredOverride === null ? "default" : placement.isRequiredOverride ? "required" : "optional";
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-muted">Section heading</span>
        <input
          className="input"
          maxLength={120}
          value={section}
          disabled={locked}
          placeholder="e.g. Emergency contact"
          onChange={(e) => setSection(e.target.value)}
          onBlur={() => {
            if (section.trim() !== (placement.sectionLabel ?? "")) update.mutate({ sectionLabel: section.trim() });
          }}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-muted">Required on this form</span>
        <select
          className="input"
          disabled={locked || update.isPending}
          value={requiredValue}
          onChange={(e) =>
            update.mutate({ isRequiredOverride: e.target.value === "default" ? null : e.target.value === "required" })
          }
        >
          <option value="default">Field default ({placement.customFieldDefinition.isRequired ? "required" : "optional"})</option>
          <option value="required">Required</option>
          <option value="optional">Optional</option>
        </select>
      </label>
      {update.error && <div className="sm:col-span-2"><ErrorBanner error={update.error} /></div>}
    </div>
  );
}

function AddFields({
  form,
  available,
  libraryEmpty,
  locked,
  onAdded,
}: {
  form: FormDefinitionDetail;
  available: { id: string; label: string; fieldKey: string; fieldType: string }[];
  libraryEmpty: boolean;
  locked: boolean;
  onAdded: () => void;
}) {
  const add = useMutation({
    mutationFn: (fieldId: string) => addFormField(form.id, { customFieldDefinitionId: fieldId, sortOrder: form.placements.length }),
    onSuccess: onAdded,
  });
  return (
    <>
      <ErrorBanner error={add.error} />
      {libraryEmpty && <p className="text-ink-faint">Your Field Library is empty. Use “+ New field” to create the first field.</p>}
      {!libraryEmpty && available.length === 0 && <p className="text-ink-faint">Every library field is already on this form.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {available.map((f) => (
          <li key={f.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-medium">{f.label}</span>
              <span className="block font-mono text-xs text-ink-faint">
                {f.fieldKey} · {f.fieldType}
              </span>
            </span>
            <SecondaryButton disabled={locked || add.isPending} onClick={() => add.mutate(f.id)}>
              Add
            </SecondaryButton>
          </li>
        ))}
      </ul>
    </>
  );
}

function IconBtn({ label, danger, children, ...rest }: { label: string; danger?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`rounded-lg border border-border p-1.5 hover:bg-canvas disabled:opacity-40 ${danger ? "text-negative" : "text-ink-muted"}`}
    >
      {children}
    </button>
  );
}
