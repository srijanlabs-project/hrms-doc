import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { listGrades } from "../../lib/api/org-settings";
import { ApiError } from "../../lib/api/http";
import { createOrReplaceCtcStructureTemplate, listCtcComponentDefinitions, listCtcStructureTemplates } from "../../lib/api/payroll";
import type { CtcTemplateBasis } from "../../lib/api/types";

const BASES: CtcTemplateBasis[] = ["PercentOfCTC", "PercentOfBasic", "FlatAmount", "Balancing"];

type Row = { basis: CtcTemplateBasis; value: string };

/** Admin-only: one reusable CTC structure per Grade. Applying a template to an employee happens from the CTC Structure tab in Compensation above. */
export function CtcStructureTemplatePanel() {
  const queryClient = useQueryClient();
  const grades = useQuery({ queryKey: ["grades"], queryFn: listGrades });
  const ctcComponents = useQuery({ queryKey: ["ctc-components"], queryFn: listCtcComponentDefinitions });
  const templates = useQuery({ queryKey: ["ctc-structure-templates"], queryFn: listCtcStructureTemplates });

  const [gradeId, setGradeId] = useState("");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<Record<string, Row>>({});

  const mutation = useMutation({
    mutationFn: () =>
      createOrReplaceCtcStructureTemplate({
        gradeId,
        name,
        components: Object.entries(rows)
          .filter(([, row]) => row.basis === "Balancing" || Number(row.value) > 0)
          .map(([componentDefinitionId, row]) => ({ componentDefinitionId, basis: row.basis, value: Number(row.value) || 0 })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ctc-structure-templates"] });
      setGradeId("");
      setName("");
      setRows({});
    },
  });

  const generalError = mutation.error instanceof ApiError ? mutation.error.message : undefined;

  return (
    <Card title="CTC Structure Templates (by Grade)">
      <p className="mb-3 text-xs text-ink-faint">
        Define the standard split for a Grade once (e.g. Basic 40% of CTC, HRA 50% of Basic, LTA ₹2,000 flat, Special Allowance
        balances the rest) — apply it to any employee in that grade from Compensation above instead of entering every component by
        hand each time.
      </p>

      {generalError && <p className="mb-3 rounded-lg bg-negative-soft px-3 py-2 text-negative">{generalError}</p>}

      <form
        className="mb-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Grade</span>
            <select required value={gradeId} onChange={(e) => setGradeId(e.target.value)} className="input">
              <option value="">Select grade</option>
              {grades.data?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Template Name</span>
            <input required placeholder="e.g. L3 Engineer Standard" value={name} onChange={(e) => setName(e.target.value)} className="input w-56" />
          </label>
        </div>

        {ctcComponents.data?.length === 0 ? (
          <p className="text-ink-muted">No CTC components defined yet — add them in the CTC Component Catalog first.</p>
        ) : (
          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-xs font-semibold uppercase text-ink-faint">
              Components — exactly one BASIC required, at most one Balancing
            </p>
            <div className="space-y-2">
              {ctcComponents.data
                ?.slice()
                .sort((a, b) => a.sequence - b.sequence)
                .map((c) => {
                  const row = rows[c.id] ?? { basis: c.code === "BASIC" ? "PercentOfCTC" : "FlatAmount", value: "" };
                  return (
                    <div key={c.id} className="flex items-end gap-2">
                      <span className="w-40 text-sm">
                        {c.name} {c.code === "BASIC" && <span className="text-negative">*</span>}
                      </span>
                      <select
                        value={row.basis}
                        onChange={(e) => setRows((prev) => ({ ...prev, [c.id]: { ...row, basis: e.target.value as CtcTemplateBasis } }))}
                        className="input w-40"
                      >
                        {BASES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                      {row.basis !== "Balancing" && (
                        <input
                          type="number"
                          min="0"
                          step={row.basis === "FlatAmount" ? "1" : "0.01"}
                          placeholder={row.basis === "FlatAmount" ? "Amount (₹)" : "Fraction (0.4=40%)"}
                          value={row.value}
                          onChange={(e) => setRows((prev) => ({ ...prev, [c.id]: { ...row, value: e.target.value } }))}
                          className="input w-40"
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending || ctcComponents.data?.length === 0}
          className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {mutation.isPending ? "Saving…" : "Save Template for Grade"}
        </button>
      </form>

      <ul className="space-y-1">
        {templates.data?.map((t) => (
          <li key={t.id} className="rounded-lg border border-border p-2 text-sm">
            <span className="font-semibold">{t.name}</span>{" "}
            <span className="text-xs text-ink-faint">
              ({grades.data?.find((g) => g.id === t.gradeId)?.code ?? t.gradeId}) ·{" "}
              {t.components.map((c) => `${c.componentDefinition.code}: ${c.basis === "Balancing" ? "balancing" : c.basis === "FlatAmount" ? `₹${c.value}` : `${c.value * 100}%`}`).join(", ")}
            </span>
          </li>
        ))}
      </ul>
      {templates.data?.length === 0 && <p className="text-ink-muted">No CTC structure templates defined yet.</p>}
    </Card>
  );
}
