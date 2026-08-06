import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { listEmployees } from "../../lib/api/employees";
import { ApiError } from "../../lib/api/http";
import {
  applyCtcStructureTemplate,
  listCompensation,
  listCtcComponentDefinitions,
  setCompensation,
  setCtcStructure,
} from "../../lib/api/payroll";

const MODES = ["FlatBasic", "CtcStructure"] as const;

/** Admin-only: set/update compensation — either the flat monthlyBasic (v1, still supported) or a real CTC structure. */
export function CompensationPanel() {
  const queryClient = useQueryClient();
  const compensation = useQuery({ queryKey: ["payroll-compensation"], queryFn: listCompensation });
  const employees = useQuery({ queryKey: ["employees"], queryFn: listEmployees });
  const ctcComponents = useQuery({ queryKey: ["ctc-components"], queryFn: listCtcComponentDefinitions });

  const [mode, setMode] = useState<(typeof MODES)[number]>("FlatBasic");
  const [employeeId, setEmployeeId] = useState("");
  const [monthlyBasic, setMonthlyBasic] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [monthlyCtc, setMonthlyCtc] = useState("");
  const [componentAmounts, setComponentAmounts] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: () => setCompensation({ employeeId, monthlyBasic: Number(monthlyBasic), effectiveFrom }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["payroll-compensation"] });
      setEmployeeId("");
      setMonthlyBasic("");
      setEffectiveFrom("");
    },
  });

  const ctcMutation = useMutation({
    mutationFn: () =>
      setCtcStructure({
        employeeId,
        monthlyCtc: Number(monthlyCtc),
        effectiveFrom,
        components: Object.entries(componentAmounts)
          .filter(([, amount]) => Number(amount) > 0)
          .map(([componentDefinitionId, amount]) => ({ componentDefinitionId, amount: Number(amount) })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["payroll-compensation"] });
      setEmployeeId("");
      setMonthlyCtc("");
      setEffectiveFrom("");
      setComponentAmounts({});
    },
  });

  const applyTemplateMutation = useMutation({
    mutationFn: () => applyCtcStructureTemplate({ employeeId, monthlyCtc: Number(monthlyCtc), effectiveFrom }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["payroll-compensation"] });
      setComponentAmounts(Object.fromEntries(result.components.map((c) => [c.componentDefinitionId, String(c.amount)])));
    },
  });

  const activeMutation = mode === "FlatBasic" ? mutation : ctcMutation;
  const generalError =
    (activeMutation.error instanceof ApiError && activeMutation.error.message) ||
    (applyTemplateMutation.error instanceof ApiError && applyTemplateMutation.error.message) ||
    undefined;
  const ctcResultWarning = ctcMutation.data?.warning;
  const gradeBandMessage = ctcMutation.data?.gradeBandCheck.severity === "warn" ? ctcMutation.data.gradeBandCheck.message : undefined;
  const templateAppliedMessage = applyTemplateMutation.data
    ? `Applied "${applyTemplateMutation.data.templateName}" — review the breakdown below, then Set CTC Structure to confirm (already saved once, but you can adjust and re-save).`
    : undefined;

  const componentSum = Object.values(componentAmounts).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const targetCtc = Number(monthlyCtc) || 0;
  const variancePct = targetCtc > 0 ? Math.abs(componentSum - targetCtc) / targetCtc : 0;

  return (
    <Card title="Compensation">
      <div className="mb-4 flex gap-1 rounded-lg bg-surface-muted p-1 text-xs font-medium">
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-md px-3 py-1.5 ${mode === m ? "bg-white shadow-sm text-ink" : "text-ink-muted"}`}
          >
            {m === "FlatBasic" ? "Flat Basic" : "CTC Structure"}
          </button>
        ))}
      </div>

      {generalError && <p className="mb-3 rounded-lg bg-negative-soft px-3 py-2 text-negative">{generalError}</p>}
      {gradeBandMessage && <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-warning">{gradeBandMessage}</p>}
      {ctcResultWarning && <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-warning">{ctcResultWarning}</p>}
      {templateAppliedMessage && <p className="mb-3 rounded-lg bg-positive-soft px-3 py-2 text-positive">{templateAppliedMessage}</p>}

      {mode === "FlatBasic" ? (
        <form
          className="mb-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Employee</span>
            <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="input">
              <option value="">Select employee</option>
              {employees.data?.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.legalName} ({e.employeeCode})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Monthly Basic (₹)</span>
            <input
              required
              type="number"
              min="1"
              step="1"
              value={monthlyBasic}
              onChange={(e) => setMonthlyBasic(e.target.value)}
              className="input w-36"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Effective From</span>
            <input
              required
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="input"
            />
          </label>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : "Set"}
          </button>
        </form>
      ) : (
        <form
          className="mb-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            ctcMutation.mutate();
          }}
        >
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Employee</span>
              <select required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="input">
                <option value="">Select employee</option>
                {employees.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.legalName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Target Monthly CTC (₹)</span>
              <input
                required
                type="number"
                min="1"
                step="1"
                value={monthlyCtc}
                onChange={(e) => setMonthlyCtc(e.target.value)}
                className="input w-40"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Effective From</span>
              <input required type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} className="input" />
            </label>

            <button
              type="button"
              disabled={applyTemplateMutation.isPending || !employeeId || !monthlyCtc || !effectiveFrom}
              onClick={() => applyTemplateMutation.mutate()}
              className="rounded-lg border border-primary px-3 py-2 text-xs font-semibold text-primary hover:bg-primary-soft disabled:opacity-50"
            >
              {applyTemplateMutation.isPending ? "Applying…" : "Apply Grade Template"}
            </button>
          </div>

          {ctcComponents.data?.length === 0 ? (
            <p className="text-ink-muted">
              No CTC components defined yet — add them in the CTC Component Catalog below (or load the India starter set) before
              structuring compensation.
            </p>
          ) : (
            <div className="rounded-lg border border-border p-3">
              <p className="mb-2 text-xs font-semibold uppercase text-ink-faint">Components (monthly ₹)</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ctcComponents.data
                  ?.slice()
                  .sort((a, b) => a.sequence - b.sequence)
                  .map((c) => (
                    <label key={c.id} className="block">
                      <span className="mb-1 block text-xs text-ink-muted">
                        {c.name} {c.code === "BASIC" && <span className="text-negative">*</span>}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required={c.code === "BASIC"}
                        value={componentAmounts[c.id] ?? ""}
                        onChange={(e) => setComponentAmounts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        className="input w-full"
                      />
                    </label>
                  ))}
              </div>
              <p className={`mt-2 text-xs ${variancePct > 0.02 ? "text-warning" : "text-ink-faint"}`}>
                Components sum to ₹{componentSum.toLocaleString("en-IN")} · Target CTC ₹{targetCtc.toLocaleString("en-IN")}
                {variancePct > 0.02 && " — more than 2% off target, will save with a warning"}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={ctcMutation.isPending || ctcComponents.data?.length === 0}
            className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {ctcMutation.isPending ? "Saving…" : "Set CTC Structure"}
          </button>
        </form>
      )}

      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-ink-faint">
          <tr>
            <th className="pb-2">Employee</th>
            <th className="pb-2">Monthly Basic</th>
            <th className="pb-2">Monthly CTC</th>
            <th className="pb-2">Effective From</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {compensation.data?.map((c) => (
            <tr key={c.id}>
              <td className="py-2">
                {c.employee.legalName} <span className="text-xs text-ink-faint">({c.employee.employeeCode})</span>
              </td>
              <td className="py-2">₹{c.monthlyBasic.toLocaleString("en-IN")}</td>
              <td className="py-2">{c.monthlyCtc != null ? `₹${c.monthlyCtc.toLocaleString("en-IN")}` : "—"}</td>
              <td className="py-2">{new Date(c.effectiveFrom).toLocaleDateString("en-IN")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {compensation.data?.length === 0 && <p className="text-ink-muted">No compensation records yet.</p>}
    </Card>
  );
}
