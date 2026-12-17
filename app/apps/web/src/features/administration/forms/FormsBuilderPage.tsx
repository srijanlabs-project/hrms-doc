import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AdminGate } from "../../../components/AdminGate";
import { TabStrip } from "../../../components/FormBits";
import { ENTITY_TYPE_LABELS, FORM_ENTITY_TYPES, listCustomFieldEntityTypes } from "../../../lib/api/dynamic-forms";
import { FieldLibraryPanel } from "./FieldLibraryPanel";
import { FormsPanel } from "./FormsPanel";

const TABS = ["Forms", "Field Library"] as const;

/** Dynamic forms builder: compose custom fields into ordered, sectioned forms, preview them, then publish. */
export function FormsBuilderPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Forms");
  const [entityType, setEntityType] = useState<string>(FORM_ENTITY_TYPES[0]);
  const entityTypes = useQuery({ queryKey: ["custom-field-entity-types"], queryFn: listCustomFieldEntityTypes, staleTime: 5 * 60_000 });
  const supported = entityTypes.data?.supported ?? FORM_ENTITY_TYPES.map((e) => ({ entityType: e, label: ENTITY_TYPE_LABELS[e] ?? e }));
  const unsupported = entityTypes.data?.unsupported ?? [];
  return (
    <AdminGate what="The Forms Builder">
      <div className="space-y-4">
        <header>
          <h1 className="text-2xl font-bold">Forms Builder</h1>
          <p className="text-ink-muted">
            Build custom data-capture forms from your field library. Fields are defined once in the Field Library, then placed, ordered and grouped
            into sections on as many forms as you like.
          </p>
        </header>
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Applies to</span>
            <select aria-label="Entity type" value={entityType} onChange={(e) => setEntityType(e.target.value)} className="input w-56">
              {supported.map((s) => (
                <option key={s.entityType} value={s.entityType}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {unsupported.length > 0 && (
            <p className="max-w-xl text-xs text-ink-faint" title={unsupported.map((u) => `${u.entityType}: ${u.reason}`).join("\n")}>
              Not supported: {unsupported.map((u) => u.entityType).join(", ")} (hover for why).
            </p>
          )}
        </div>
        <TabStrip tabs={TABS} value={tab} onChange={setTab} />
        {tab === "Forms" ? (
          <FormsPanel key={entityType} entityType={entityType} onOpenLibrary={() => setTab("Field Library")} />
        ) : (
          <FieldLibraryPanel key={entityType} entityType={entityType} />
        )}
      </div>
    </AdminGate>
  );
}
