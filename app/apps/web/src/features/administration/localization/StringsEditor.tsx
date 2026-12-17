import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { ErrorBanner, PrimaryButton, SecondaryButton } from "../../../components/FormBits";
import { Badge } from "../../../components/ui/Badge";
import { Card } from "../../../components/ui/Card";
import { listTranslationStrings, upsertTranslationString, type Locale } from "../../../lib/api/localization";
import { downloadTextFile, parseCsv, toCsv } from "./csv";

interface Row {
  namespace: string;
  key: string;
  /** Text in the locale being edited ("" when missing). */
  value: string;
  /** Text in the default locale, for reference. */
  source: string | null;
  missing: boolean;
}

const rowId = (namespace: string, key: string) => `${namespace}\u0000${key}`;

/** Translation strings for one locale: search, namespace + missing-only filters, inline edit, add, CSV import/export. */
export function StringsEditor({ locale, locales }: { locale: Locale; locales: Locale[] }) {
  const queryClient = useQueryClient();
  const defaultLocale = locales.find((l) => l.isDefault);
  const compareToDefault = !!defaultLocale && defaultLocale.id !== locale.id;

  const strings = useQuery({ queryKey: ["translation-strings", locale.id], queryFn: () => listTranslationStrings(locale.id) });
  const defaults = useQuery({
    queryKey: ["translation-strings", defaultLocale?.id],
    queryFn: () => listTranslationStrings(defaultLocale!.id),
    enabled: compareToDefault,
  });

  const [search, setSearch] = useState("");
  const [namespace, setNamespace] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);

  const rows = useMemo<Row[]>(() => {
    const map = new Map<string, Row>();
    for (const s of strings.data ?? []) map.set(rowId(s.namespace, s.key), { namespace: s.namespace, key: s.key, value: s.value, source: null, missing: false });
    if (compareToDefault) {
      for (const d of defaults.data ?? []) {
        const id = rowId(d.namespace, d.key);
        const existing = map.get(id);
        if (existing) existing.source = d.value;
        else map.set(id, { namespace: d.namespace, key: d.key, value: "", source: d.value, missing: true });
      }
    }
    return [...map.values()].sort((a, b) => a.namespace.localeCompare(b.namespace) || a.key.localeCompare(b.key));
  }, [strings.data, defaults.data, compareToDefault]);

  const namespaces = useMemo(() => [...new Set(rows.map((r) => r.namespace))].sort(), [rows]);
  const missingCount = rows.filter((r) => r.missing).length;
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!namespace || r.namespace === namespace) &&
        (!missingOnly || r.missing) &&
        (!term || [r.namespace, r.key, r.value, r.source ?? ""].some((v) => v.toLowerCase().includes(term))),
    );
  }, [rows, search, namespace, missingOnly]);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["translation-strings", locale.id] });
  const loading = strings.isLoading || (compareToDefault && defaults.isLoading);

  function exportCsv() {
    const data = [["namespace", "key", "value"], ...rows.map((r) => [r.namespace, r.key, r.value])];
    downloadTextFile(`translations-${locale.code}.csv`, toCsv(data));
  }

  return (
    <Card
      title={`Strings — ${locale.name} (${locale.code})`}
      action={
        <div className="flex flex-wrap gap-2">
          <SecondaryButton onClick={exportCsv} disabled={rows.length === 0}>
            Export CSV
          </SecondaryButton>
        </div>
      }
    >
      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_12rem_auto] sm:items-center">
        <input aria-label="Search strings" placeholder="Search namespace, key or text…" value={search} onChange={(e) => setSearch(e.target.value)} className="input" />
        <select aria-label="Namespace" value={namespace} onChange={(e) => setNamespace(e.target.value)} className="input">
          <option value="">All namespaces</option>
          {namespaces.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <label className={`flex items-center gap-2 ${compareToDefault ? "" : "opacity-50"}`} title={compareToDefault ? undefined : "Missing-translation checks compare against the default locale; this is the default (or none is set)."}>
          <input type="checkbox" disabled={!compareToDefault} checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
          <span>Missing only{compareToDefault ? ` (${missingCount})` : ""}</span>
        </label>
      </div>

      {!defaultLocale && locales.length > 0 && (
        <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">No default locale is set, so missing translations cannot be detected.</p>
      )}

      <AddStringForm locale={locale} compareToDefault={compareToDefault} onAdded={refresh} />
      <ImportCsv locale={locale} onDone={refresh} />

      {loading && <p className="text-ink-faint">Loading strings…</p>}
      {strings.isError && <ErrorBanner error={strings.error} fallback="Could not load strings." />}
      {!loading && rows.length === 0 && <p className="text-ink-faint">No strings for this locale yet. Add one above or import a CSV.</p>}
      {!loading && rows.length > 0 && visible.length === 0 && <p className="text-ink-faint">No strings match the current filters.</p>}

      {visible.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Key</th>
                {compareToDefault && <th className="px-3 py-2 font-medium">Default ({defaultLocale?.code})</th>}
                <th className="px-3 py-2 font-medium">Translation</th>
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, 300).map((r) => (
                <StringRow key={`${rowId(r.namespace, r.key)}-${r.value}`} row={r} locale={locale} showSource={compareToDefault} onSaved={refresh} />
              ))}
            </tbody>
          </table>
          {visible.length > 300 && <p className="mt-2 text-xs text-ink-faint">Showing the first 300 of {visible.length} matches — narrow the filters to see the rest.</p>}
        </div>
      )}
    </Card>
  );
}

function StringRow({ row, locale, showSource, onSaved }: { row: Row; locale: Locale; showSource: boolean; onSaved: () => void }) {
  const [value, setValue] = useState(row.value);
  const save = useMutation({
    mutationFn: () => upsertTranslationString({ localeId: locale.id, namespace: row.namespace, key: row.key, value }),
    onSuccess: onSaved,
  });
  const dirty = value !== row.value && !(row.missing && value === "");
  return (
    <tr className="border-b border-border align-top last:border-0">
      <td className="px-3 py-2">
        <span className="block text-xs text-ink-faint">{row.namespace}</span>
        <span className="block break-all font-mono text-xs">{row.key}</span>
        {row.missing && <Badge tone="warning">Missing</Badge>}
      </td>
      {showSource && <td className="px-3 py-2 text-ink-muted">{row.source}</td>}
      <td className="px-3 py-2">
        <div className="flex gap-2">
          <textarea
            aria-label={`Translation for ${row.namespace} ${row.key}`}
            rows={1}
            maxLength={4000}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="input min-w-48 flex-1"
          />
          <button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate()}
            className="self-start rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-40"
          >
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
        {save.error && <ErrorBanner error={save.error} />}
      </td>
    </tr>
  );
}

function AddStringForm({ locale, compareToDefault, onAdded }: { locale: Locale; compareToDefault: boolean; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [namespace, setNamespace] = useState("");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const add = useMutation({
    mutationFn: () => upsertTranslationString({ localeId: locale.id, namespace: namespace.trim(), key: key.trim(), value }),
    onSuccess: () => {
      setKey("");
      setValue("");
      onAdded();
    },
  });
  if (!open) {
    return (
      <div className="mb-3">
        <PrimaryButton onClick={() => setOpen(true)}>+ Add string</PrimaryButton>
      </div>
    );
  }
  return (
    <form
      className="mb-4 space-y-2 rounded-lg border border-border bg-canvas p-3"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <input required maxLength={120} value={namespace} onChange={(e) => setNamespace(e.target.value)} placeholder="Namespace e.g. leave.notification" aria-label="Namespace" className="input" />
        <input required maxLength={120} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Key e.g. approved.subject" aria-label="Key" className="input font-mono" />
        <input required maxLength={4000} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Text" aria-label="Text" className="input" />
      </div>
      {compareToDefault && <p className="text-xs text-ink-faint">Tip: define the key in the default locale too so it can be tracked as missing in other languages.</p>}
      <ErrorBanner error={add.error} />
      <div className="flex gap-2">
        <button type="submit" disabled={!namespace.trim() || !key.trim() || add.isPending} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60">
          {add.isPending ? "Saving…" : "Save string"}
        </button>
        <SecondaryButton onClick={() => setOpen(false)}>Close</SecondaryButton>
      </div>
    </form>
  );
}

interface ParsedImport {
  rows: { namespace: string; key: string; value: string }[];
  problems: string[];
}

function parseImport(text: string): ParsedImport {
  const table = parseCsv(text);
  const problems: string[] = [];
  const rows: ParsedImport["rows"] = [];
  const start = table[0]?.[0]?.trim().toLowerCase() === "namespace" ? 1 : 0;
  table.slice(start).forEach((cells, i) => {
    const line = i + start + 1;
    const [namespace = "", key = "", rawValue = ""] = cells.map((c) => c.trim());
    const value = (cells[2] ?? rawValue).replace(/^'(?=[=+\-@])/, "");
    if (!namespace || !key) problems.push(`Line ${line}: namespace and key are required.`);
    else if (namespace.length > 120 || key.length > 120) problems.push(`Line ${line}: namespace/key longer than 120 characters.`);
    else if (value.length > 4000) problems.push(`Line ${line}: text longer than 4000 characters.`);
    else rows.push({ namespace, key, value });
  });
  return { rows, problems };
}

function ImportCsv({ locale, onDone }: { locale: Locale; onDone: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<{ done: number; failed: number } | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    if (!parsed) return;
    setRunning(true);
    let done = 0;
    let failed = 0;
    setProgress({ done, failed });
    for (const r of parsed.rows) {
      try {
        await upsertTranslationString({ localeId: locale.id, ...r });
        done++;
      } catch {
        failed++;
      }
      setProgress({ done, failed });
    }
    setRunning(false);
    onDone();
  }

  return (
    <div className="mb-4 rounded-lg border border-dashed border-border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-medium">Import CSV</span>
        <span className="text-xs text-ink-faint">Columns: namespace, key, value. Existing keys are overwritten.</span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV file to import"
          className="text-xs"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setProgress(null);
            if (!file) return setParsed(null);
            setFileName(file.name);
            if (file.size > 2 * 1024 * 1024) return setParsed({ rows: [], problems: ["File is larger than 2 MB."] });
            setParsed(parseImport(await file.text()));
          }}
        />
      </div>
      {parsed && (
        <div className="mt-2 space-y-2 text-xs">
          <p>
            <strong>{fileName}</strong>: {parsed.rows.length} string(s) ready{parsed.problems.length > 0 ? `, ${parsed.problems.length} problem row(s) skipped` : ""}.
          </p>
          {parsed.problems.slice(0, 5).map((p) => (
            <p key={p} className="text-negative">
              {p}
            </p>
          ))}
          {parsed.rows.length > 500 && <p className="text-warning">Large import: this makes one request per string and may take a while.</p>}
          {progress && (
            <p role="status">
              {running ? "Importing…" : "Finished."} {progress.done} saved{progress.failed ? `, ${progress.failed} failed` : ""}.
            </p>
          )}
          <button
            type="button"
            disabled={running || parsed.rows.length === 0}
            onClick={() => void run()}
            className="rounded-lg bg-primary px-3 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {running ? "Importing…" : `Import ${parsed.rows.length} into ${locale.code}`}
          </button>
        </div>
      )}
    </div>
  );
}
