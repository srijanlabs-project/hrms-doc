import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { createLeavePolicy, listLeavePolicies } from "../../lib/api/leave";
import type { PolicyScope } from "../../lib/api/types";
import { PolicyScopePicker } from "../org-settings/PolicyScopePicker";

const LEAVE_TYPES = ["Annual", "Casual", "Sick", "Comp Off", "Maternity", "Paternity"] as const;

const scopeLabel = (scope: PolicyScope) => (scope === "Tenant" ? "Whole Company" : scope);

/** org_admin/hr_ops only — no dedicated admin UI existed before this; policies could only be created via the API or the generic bulk-import panel. */
export function LeavePolicyAdminPanel() {
  const queryClient = useQueryClient();
  const policies = useQuery({ queryKey: ["leave-policies"], queryFn: listLeavePolicies });

  const [leaveType, setLeaveType] = useState<(typeof LEAVE_TYPES)[number]>("Annual");
  const [name, setName] = useState("");
  const [annualDays, setAnnualDays] = useState("");
  const [carryForwardCapDays, setCarryForwardCapDays] = useState("");
  const [sandwichRuleEnabled, setSandwichRuleEnabled] = useState(false);
  const [scope, setScope] = useState<PolicyScope>("Tenant");
  const [scopeId, setScopeId] = useState("");

  const createMutation = useMutation({
    mutationFn: () =>
      createLeavePolicy({
        leaveType,
        name,
        annualDays: Number(annualDays),
        carryForwardCapDays: carryForwardCapDays ? Number(carryForwardCapDays) : undefined,
        sandwichRuleEnabled,
        scope,
        scopeId: scope === "Tenant" ? undefined : scopeId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["leave-policies"] });
      setName("");
      setAnnualDays("");
      setCarryForwardCapDays("");
      setSandwichRuleEnabled(false);
      setScope("Tenant");
      setScopeId("");
    },
  });
  const errorMessage = createMutation.error instanceof ApiError ? createMutation.error.message : undefined;

  return (
    <Card title="Leave Policies (Admin)">
      <p className="mb-3 text-xs text-ink-faint">
        Grade/Designation/Department overrides win over the whole-company entitlement for the same leave type — most-specific match
        applies.
      </p>
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <form
        className="mb-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Leave Type</span>
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as typeof leaveType)} className="input w-32">
            {LEAVE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Policy Name</span>
          <input required placeholder="e.g. Annual Leave — L3" value={name} onChange={(e) => setName(e.target.value)} className="input w-48" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Annual Days</span>
          <input required type="number" min="1" step="0.5" value={annualDays} onChange={(e) => setAnnualDays(e.target.value)} className="input w-24" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Carry-Forward Cap</span>
          <input type="number" min="0" step="0.5" value={carryForwardCapDays} onChange={(e) => setCarryForwardCapDays(e.target.value)} className="input w-24" />
        </label>
        <label className="flex items-center gap-2 pb-2 text-xs text-ink-muted">
          <input type="checkbox" checked={sandwichRuleEnabled} onChange={(e) => setSandwichRuleEnabled(e.target.checked)} />
          Sandwich rule
        </label>
        <PolicyScopePicker scope={scope} scopeId={scopeId} onScopeChange={setScope} onScopeIdChange={setScopeId} />
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
        >
          {createMutation.isPending ? "Saving…" : "Add Policy"}
        </button>
      </form>
      <ul className="space-y-1">
        {policies.data?.map((p) => (
          <li key={p.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
            <span>
              {p.leaveType} — {p.name} · {p.annualDays} days/yr{" "}
              <span className="text-xs text-ink-faint">({scopeLabel(p.scope)})</span>
            </span>
            <Badge tone={p.status === "Active" ? "positive" : "neutral"}>{p.status}</Badge>
          </li>
        ))}
        {policies.data?.length === 0 && <p className="text-xs text-ink-faint">No leave policies yet.</p>}
      </ul>
    </Card>
  );
}
