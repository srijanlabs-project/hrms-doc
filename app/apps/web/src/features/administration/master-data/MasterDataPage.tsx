import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AdminGate } from "../../../components/AdminGate";
import { ErrorBanner, Field, fieldErrorsOf, PrimaryButton } from "../../../components/FormBits";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import { createMasterDataSet, listMasterDataSets, updateMasterDataSet, type MasterDataSet } from "../../../lib/api/master-data";
import { MasterDataSetDetail } from "./MasterDataSetDetail";

/** Master data manager: admin-defined lookup lists (dropdown option sets) and their values. */
export function MasterDataPage() {
  return (
    <AdminGate what="Master Data">
      <MasterDataBody />
    </AdminGate>
  );
}

function MasterDataBody() {
  const sets = useQuery({ queryKey: ["master-data-sets"], queryFn: listMasterDataSets });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [modal, setModal] = useState<"new" | "edit" | null>(null);

  const selected = sets.data?.find((s) => s.key === selectedKey) ?? sets.data?.[0];
  useEffect(() => {
    if (!selectedKey && sets.data?.[0]) setSelectedKey(sets.data[0].key);
  }, [sets.data, selectedKey]);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Master Data</h1>
        <p className="text-ink-muted">Maintain reusable lookup lists — such as dropdown choices — in one place. Each value has a stable code and a display label.</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <Card title={`Sets${sets.data ? ` (${sets.data.length})` : ""}`} action={<PrimaryButton onClick={() => setModal("new")}>+ New Set</PrimaryButton>}>
          {sets.isLoading && <p className="text-ink-faint">Loading sets…</p>}
          {sets.isError && <ErrorBanner error={sets.error} fallback="Could not load master data sets." />}
          {sets.data?.length === 0 && <p className="text-ink-faint">No sets yet. Create one (e.g. “Blood groups”) and add its values.</p>}
          <ul className="space-y-1">
            {sets.data?.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelectedKey(s.key)}
                  className={`w-full rounded-lg px-3 py-2 text-left ${selected?.id === s.id ? "bg-primary-soft text-primary" : "hover:bg-canvas"}`}
                >
                  <span className="block truncate font-medium">{s.label}</span>
                  <span className="block truncate font-mono text-xs text-ink-faint">{s.key}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {selected ? (
          <MasterDataSetDetail setKey={selected.key} onRename={() => setModal("edit")} onDeleted={() => setSelectedKey(null)} />
        ) : (
          <Card>
            <p className="text-ink-faint">{sets.isLoading ? "Loading…" : "Select or create a set to manage its values."}</p>
          </Card>
        )}
      </div>

      {modal === "new" && <SetModal onClose={() => setModal(null)} onSaved={(s) => setSelectedKey(s.key)} />}
      {modal === "edit" && selected && <SetModal set={selected} onClose={() => setModal(null)} />}
    </div>
  );
}

function SetModal({ set, onClose, onSaved }: { set?: MasterDataSet; onClose: () => void; onSaved?: (s: MasterDataSet) => void }) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState(set?.label ?? "");
  const [key, setKey] = useState(set?.key ?? "");
  const [keyTouched, setKeyTouched] = useState(false);
  const keyValid = /^[a-z][a-z0-9_]*$/.test(key);

  const mutation = useMutation({
    mutationFn: () => (set ? updateMasterDataSet(set.id, { label: label.trim() }) : createMasterDataSet({ key, label: label.trim() })),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["master-data-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["master-data-set", saved.key] });
      onSaved?.(saved);
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);

  return (
    <Modal title={set ? "Rename Set" : "New Set"} onClose={onClose}>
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
              if (!set && !keyTouched) setKey(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[0-9]+/, ""));
            }}
            placeholder="Blood groups"
            className="input"
          />
        </Field>
        <Field
          label="Key"
          hint={set ? "The key cannot be changed." : "Stable machine name: lowercase letters, digits and underscores."}
          error={fe.key ?? (!set && key && !keyValid ? "Start with a letter; only a–z, 0–9 and _." : undefined)}
        >
          <input
            required
            maxLength={60}
            value={key}
            disabled={!!set}
            onChange={(e) => {
              setKeyTouched(true);
              setKey(e.target.value);
            }}
            className="input font-mono disabled:bg-canvas disabled:text-ink-muted"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!label.trim() || (!set && !keyValid) || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : set ? "Save" : "Create Set"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
