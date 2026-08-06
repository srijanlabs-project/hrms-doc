import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { runLeaveAccrual } from "../../lib/api/leave";

function defaultPeriodLabel(frequency: "Monthly" | "Annual") {
  const now = new Date();
  return frequency === "Monthly"
    ? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`
    : String(now.getUTCFullYear());
}

/** Admin-only: "Real accrual model" catalog gap closure — posts periodic accrual entries for any LeavePolicy that has accrualFrequency configured. org_admin/hr_ops. */
export function LeaveAccrualPanel() {
  const queryClient = useQueryClient();
  const [frequency, setFrequency] = useState<"Monthly" | "Annual">("Monthly");
  const [periodLabel, setPeriodLabel] = useState(defaultPeriodLabel("Monthly"));
  const [result, setResult] = useState<string | null>(null);

  const accrualMutation = useMutation({
    mutationFn: () => runLeaveAccrual(periodLabel, frequency),
    onSuccess: (r) => {
      setResult(
        `Posted ${r.posted} accrual entr${r.posted === 1 ? "y" : "ies"} for ${r.periodLabel} (${r.skippedExisting} already posted, ${r.skippedNoPolicy} had no matching accrual policy).`,
      );
      queryClient.invalidateQueries({ queryKey: ["leave-ledger"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
    },
  });

  return (
    <Card title="Leave Accrual">
      <p className="mb-3 text-sm text-ink-muted">
        Posts one Accrual entry per employee for every leave type configured with a Monthly or Annual accrual
        rule on its policy. Additive alongside the existing live-proration balance — only applies to leave
        types where an admin has explicitly set an accrual rule. Safe to re-run for the same period.
      </p>
      {accrualMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{accrualMutation.error.message}</p>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setResult(null);
          accrualMutation.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Frequency</span>
          <select
            value={frequency}
            onChange={(e) => {
              const next = e.target.value as "Monthly" | "Annual";
              setFrequency(next);
              setPeriodLabel(defaultPeriodLabel(next));
            }}
            className="input w-32"
          >
            <option value="Monthly">Monthly</option>
            <option value="Annual">Annual</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Period label</span>
          <input
            required
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="input w-32"
          />
        </label>
        <button
          type="submit"
          disabled={accrualMutation.isPending}
          className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-hover disabled:opacity-60"
        >
          {accrualMutation.isPending ? "Running…" : "Run Accrual"}
        </button>
        {result && <span className="text-xs text-ink-faint">{result}</span>}
      </form>
    </Card>
  );
}
