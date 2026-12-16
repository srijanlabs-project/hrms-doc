import { useMemo, useState } from "react";
import type { Employee } from "../../lib/api/types";

/**
 * Searchable multi-select over the tenant's employees. Selected employees stay visible as removable chips even when
 * they no longer match the search. Separated / archived staff are hidden unless they are already selected.
 */
export function EmployeePicker({
  employees,
  selectedIds,
  onChange,
  single = false,
  placeholder = "Search by name or employee code…",
}: {
  employees: Employee[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Single-select mode: picking an employee replaces the current selection. */
  single?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const byId = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((e) => {
      if (!selected.has(e.id) && (e.status === "Separated" || e.status === "Archived")) return false;
      if (!q) return true;
      return e.legalName.toLowerCase().includes(q) || e.employeeCode.toLowerCase().includes(q);
    });
  }, [employees, query, selected]);

  function toggle(id: string) {
    if (single) {
      onChange(selected.has(id) ? [] : [id]);
      return;
    }
    onChange(selected.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  return (
    <div>
      {selectedIds.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selectedIds.map((id) => {
            const e = byId.get(id);
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
                {e ? `${e.legalName} (${e.employeeCode})` : id.slice(0, 8)}
                <button type="button" aria-label="Remove" onClick={() => toggle(id)} className="hover:text-negative">
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} className="input" />
      <div className="mt-2 flex items-center justify-between text-xs text-ink-faint">
        <span>
          {single ? `${visible.length} shown` : `${selectedIds.length} selected · ${visible.length} shown`}
        </span>
        {!single && (
          <span className="flex gap-3">
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => onChange(Array.from(new Set([...selectedIds, ...visible.map((e) => e.id)])))}
            >
              Select shown
            </button>
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => onChange([])}>
              Clear all
            </button>
          </span>
        )}
      </div>
      <ul className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-border">
        {visible.map((e) => (
          <li key={e.id} className="border-b border-border last:border-0">
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-primary-soft">
              <input type={single ? "radio" : "checkbox"} checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
              <span className="flex-1">{e.legalName}</span>
              <span className="font-mono text-xs text-ink-muted">{e.employeeCode}</span>
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className="px-3 py-4 text-center text-ink-faint">No employees match.</li>}
      </ul>
    </div>
  );
}
