import { Card } from "../../../components/ui/Card";
import type { FormDefinitionDetail, FormPlacement } from "../../../lib/api/dynamic-forms";

/** Read-only rendering of the form as an end user would see it. Inputs are inert: nothing here submits or stores data. */
export function FormPreview({ form }: { form: FormDefinitionDetail }) {
  const sections: { label: string | null; items: FormPlacement[] }[] = [];
  for (const p of form.placements) {
    const label = p.sectionLabel?.trim() || null;
    const last = sections.at(-1);
    if (last && last.label === label) last.items.push(p);
    else sections.push({ label, items: [p] });
  }

  return (
    <Card title="Preview">
      <p className="mb-4 text-xs text-ink-faint">This is how the form will look. The preview is inert — nothing you type here is saved.</p>
      {form.placements.length === 0 && <p className="text-ink-faint">Nothing to preview yet. Add fields on the Design tab.</p>}
      <form className="max-w-xl space-y-5" onSubmit={(e) => e.preventDefault()} aria-label={`${form.name} preview`}>
        {sections.map((section, i) => (
          <fieldset key={i} className="space-y-3">
            {section.label && <legend className="mb-1 border-b border-border pb-1 text-sm font-semibold">{section.label}</legend>}
            {section.items.map((p) => (
              <PreviewField key={p.id} placement={p} />
            ))}
          </fieldset>
        ))}
      </form>
    </Card>
  );
}

function PreviewField({ placement }: { placement: FormPlacement }) {
  const def = placement.customFieldDefinition;
  const required = placement.isRequiredOverride ?? def.isRequired;
  const id = `preview-${placement.id}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink-muted">
        {def.label}
        {required && <span className="ml-0.5 text-negative">*</span>}
      </label>
      {def.fieldType === "Boolean" ? (
        <label className="flex items-center gap-2">
          <input id={id} type="checkbox" />
          <span className="text-ink-muted">Yes</span>
        </label>
      ) : def.fieldType === "Select" ? (
        <select id={id} className="input" defaultValue="">
          <option value="" disabled>
            Select…
          </option>
          {def.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input id={id} className="input" type={def.fieldType === "Number" ? "number" : def.fieldType === "Date" ? "date" : "text"} />
      )}
    </div>
  );
}
