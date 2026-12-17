import { useState } from "react";
import { AdminGate } from "../../../components/AdminGate";
import { TabStrip } from "../../../components/FormBits";
import { FieldLibraryPanel } from "./FieldLibraryPanel";
import { FormsPanel } from "./FormsPanel";

const TABS = ["Forms", "Field Library"] as const;

/** Dynamic forms builder: compose custom fields into ordered, sectioned forms, preview them, then publish. */
export function FormsBuilderPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Forms");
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
        <TabStrip tabs={TABS} value={tab} onChange={setTab} />
        {tab === "Forms" ? <FormsPanel onOpenLibrary={() => setTab("Field Library")} /> : <FieldLibraryPanel />}
      </div>
    </AdminGate>
  );
}
