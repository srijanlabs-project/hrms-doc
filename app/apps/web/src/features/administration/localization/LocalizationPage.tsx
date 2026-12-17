import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AdminGate } from "../../../components/AdminGate";
import { ErrorBanner, Field, fieldErrorsOf, PrimaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import { createLocale, listLocales } from "../../../lib/api/localization";
import { StringsEditor } from "./StringsEditor";

/** Localization editor — org_admin only (the API enforces the same). */
export function LocalizationPage() {
  return (
    <AdminGate roles={["org_admin"]} what="Localization">
      <LocalizationBody />
    </AdminGate>
  );
}

function LocalizationBody() {
  const locales = useQuery({ queryKey: ["locales"], queryFn: listLocales });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const selected = locales.data?.find((l) => l.id === selectedId) ?? locales.data?.find((l) => l.isDefault) ?? locales.data?.[0];
  useEffect(() => {
    if (!selectedId && selected) setSelectedId(selected.id);
  }, [selected, selectedId]);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Localization</h1>
        <p className="text-ink-muted">
          Manage the languages your workspace supports and the text used in each. Strings fall back to the default locale, and then to the built-in English
          text, when a translation is missing.
        </p>
      </header>

      <Card title={`Locales${locales.data ? ` (${locales.data.length})` : ""}`} action={<PrimaryButton onClick={() => setAdding(true)}>+ Add Locale</PrimaryButton>}>
        {locales.isLoading && <p className="text-ink-faint">Loading locales…</p>}
        {locales.isError && <ErrorBanner error={locales.error} fallback="Could not load locales." />}
        {locales.data?.length === 0 && (
          <p className="text-ink-faint">
            No locales yet. Add your default locale first (for example <span className="font-mono">en</span>), then any additional languages.
          </p>
        )}
        <ul className="flex flex-wrap gap-2">
          {locales.data?.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => setSelectedId(l.id)}
                className={`rounded-lg border px-3 py-2 text-left ${selected?.id === l.id ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-canvas"}`}
              >
                <span className="block font-medium">{l.name}</span>
                <span className="flex items-center gap-2 font-mono text-xs text-ink-faint">
                  {l.code}
                  {l.isDefault && <Badge tone="positive">Default</Badge>}
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-xs text-ink-faint">
                  {l.stringCount} string{l.stringCount === 1 ? "" : "s"}
                  {l.missingCount !== null && (l.missingCount > 0 ? <Badge tone="warning">{l.missingCount} missing</Badge> : <Badge tone="positive">Complete</Badge>)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      {selected && locales.data && <StringsEditor key={selected.id} locale={selected} locales={locales.data} />}
      {adding && <LocaleModal hasDefault={!!locales.data?.some((l) => l.isDefault)} onClose={() => setAdding(false)} onSaved={(id) => setSelectedId(id)} />}
    </div>
  );
}

function LocaleModal({ hasDefault, onClose, onSaved }: { hasDefault: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [isDefault, setIsDefault] = useState(!hasDefault);
  const codeValid = /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,4})?$/.test(code) && code.length <= 10;

  const mutation = useMutation({
    mutationFn: () => createLocale({ code: code.trim(), name: name.trim(), isDefault }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["locales"] });
      onSaved(created.id);
      onClose();
    },
  });
  const fe = fieldErrorsOf(mutation.error);

  return (
    <Modal title="Add Locale" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {!Object.keys(fe).length && <ErrorBanner error={mutation.error} />}
        <Field label="Code" hint="Language tag such as en, hi, fr or pt-BR." error={fe.code ?? (code && !codeValid ? "Use a 2–3 letter language code, optionally with a region (pt-BR)." : undefined)}>
          <input required maxLength={10} value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="hi" className="input font-mono" />
        </Field>
        <Field label="Name" error={fe.name}>
          <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Hindi" className="input" />
        </Field>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
          <span>Make this the default locale</span>
        </label>
        {isDefault && hasDefault && (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            A default locale already exists. If the server allows a second default, lookups use the first one found — keep a single default.
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!codeValid || !name.trim() || mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Adding…" : "Add Locale"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
