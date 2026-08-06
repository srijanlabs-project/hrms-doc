import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { createCtcComponentDefinition, ensureCtcComponentDefaults, listCtcComponentDefinitions } from "../../lib/api/payroll";

const BASES = ["FlatAmount", "PercentOfBasic", "PercentOfCTC"] as const;

/** Admin-only: the tenant catalog of CTC structure components (Basic/HRA/LTA/...) — separate from the ad hoc Pay Component catalog above. */
export function CtcComponentCatalogPanel() {
  const queryClient = useQueryClient();
  const components = useQuery({ queryKey: ["ctc-components"], queryFn: listCtcComponentDefinitions });

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [calculationBasis, setCalculationBasis] = useState<(typeof BASES)[number]>("FlatAmount");

  const createMutation = useMutation({
    mutationFn: () => createCtcComponentDefinition({ code, name, calculationBasis }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ctc-components"] });
      setCode("");
      setName("");
    },
  });

  const defaultsMutation = useMutation({
    mutationFn: ensureCtcComponentDefaults,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["ctc-components"] }),
  });

  return (
    <Card title="CTC Component Catalog">
      <p className="mb-3 text-xs text-ink-faint">
        Defines the components a CTC structure is built from (Basic, HRA, LTA…). Used by the CTC Structure entry mode in
        Compensation below — separate from the ad hoc Pay Component catalog, which is for one-off perks/deductions.
      </p>

      {components.data?.length === 0 && (
        <button
          type="button"
          onClick={() => defaultsMutation.mutate()}
          disabled={defaultsMutation.isPending}
          className="mb-3 rounded-lg border border-primary px-3 py-2 text-xs font-semibold text-primary hover:bg-primary-soft disabled:opacity-60"
        >
          {defaultsMutation.isPending ? "Loading…" : "Load India starter set (Basic, HRA, LTA, Conveyance, Medical, Special Allowance)"}
        </button>
      )}

      {createMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{createMutation.error.message}</p>
      )}
      <form
        className="mb-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <input required placeholder="Code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="input w-32" />
        <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="input w-48" />
        <select value={calculationBasis} onChange={(e) => setCalculationBasis(e.target.value as typeof calculationBasis)} className="input">
          {BASES.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
          Add Component
        </button>
      </form>

      <ul className="space-y-1">
        {components.data
          ?.slice()
          .sort((a, b) => a.sequence - b.sequence)
          .map((c) => (
            <li key={c.id} className="rounded-lg border border-border p-2 text-sm">
              <span className="font-mono text-xs text-ink-faint">{c.code}</span> {c.name} · {c.calculationBasis}
            </li>
          ))}
      </ul>
      {components.data?.length === 0 && <p className="text-ink-muted">No CTC components defined yet.</p>}
    </Card>
  );
}
