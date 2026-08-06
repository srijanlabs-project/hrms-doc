import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { createExpensePolicy, listExpensePolicies } from "../../lib/api/expense";
import type { PolicyScope, TravelClass } from "../../lib/api/types";
import { PolicyScopePicker } from "../org-settings/PolicyScopePicker";

const TRAVEL_CLASSES: TravelClass[] = ["Economy", "PremiumEconomy", "Business", "First"];
const CATEGORIES = ["Travel", "Lodging", "Meals", "Transport", "OfficeSupplies", "Other"];

const scopeLabel = (scope: PolicyScope) => (scope === "Tenant" ? "Whole Company" : scope);

/** org_admin/hr_ops only — class-of-travel, hotel star rating, and per-category claim caps by Grade/Designation/Department. Closes the second half of the Gap Register's "policy tiers" P0 item (per-diem grade-scoping shipped earlier). */
export function ExpensePolicyAdminPanel() {
  const queryClient = useQueryClient();
  const policies = useQuery({ queryKey: ["expense-policies"], queryFn: listExpensePolicies });

  const [scope, setScope] = useState<PolicyScope>("Tenant");
  const [scopeId, setScopeId] = useState("");
  const [maxTravelClass, setMaxTravelClass] = useState<TravelClass | "">("");
  const [maxHotelStarRating, setMaxHotelStarRating] = useState("");
  const [categoryCaps, setCategoryCaps] = useState<Record<string, string>>({});

  const createMutation = useMutation({
    mutationFn: () =>
      createExpensePolicy({
        scope,
        scopeId: scope === "Tenant" ? undefined : scopeId,
        maxTravelClass: maxTravelClass || undefined,
        maxHotelStarRating: maxHotelStarRating ? Number(maxHotelStarRating) : undefined,
        categoryCaps: Object.entries(categoryCaps)
          .filter(([, amount]) => Number(amount) > 0)
          .map(([category, amount]) => ({ category, maxAmount: Number(amount) })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["expense-policies"] });
      setScope("Tenant");
      setScopeId("");
      setMaxTravelClass("");
      setMaxHotelStarRating("");
      setCategoryCaps({});
    },
  });
  const errorMessage = createMutation.error instanceof ApiError ? createMutation.error.message : undefined;

  return (
    <Card title="Expense &amp; Travel Policy Tiers (Admin)">
      <p className="mb-3 text-xs text-ink-faint">
        Class of travel, hotel star rating, and per-category claim caps by Grade/Designation/Department — warn-only, submissions
        outside the tier still go through with a flagged warning rather than being blocked.
      </p>
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <form
        className="mb-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <div className="flex flex-wrap items-end gap-2">
          <PolicyScopePicker scope={scope} scopeId={scopeId} onScopeChange={setScope} onScopeIdChange={setScopeId} />
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Max Travel Class</span>
            <select value={maxTravelClass} onChange={(e) => setMaxTravelClass(e.target.value as TravelClass)} className="input w-40">
              <option value="">No restriction</option>
              {TRAVEL_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Max Hotel Stars</span>
            <input
              type="number"
              min="1"
              max="7"
              placeholder="No restriction"
              value={maxHotelStarRating}
              onChange={(e) => setMaxHotelStarRating(e.target.value)}
              className="input w-32"
            />
          </label>
        </div>

        <div className="rounded-lg border border-border p-3">
          <p className="mb-2 text-xs font-semibold uppercase text-ink-faint">Category Caps (₹, leave blank for no cap)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CATEGORIES.map((cat) => (
              <label key={cat} className="block">
                <span className="mb-1 block text-xs text-ink-muted">{cat}</span>
                <input
                  type="number"
                  min="0"
                  value={categoryCaps[cat] ?? ""}
                  onChange={(e) => setCategoryCaps((prev) => ({ ...prev, [cat]: e.target.value }))}
                  className="input w-full"
                />
              </label>
            ))}
          </div>
        </div>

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
          <li key={p.id} className="rounded-lg border border-border p-2 text-sm">
            <div className="flex items-center justify-between">
              <span>
                {p.maxTravelClass ? `Max ${p.maxTravelClass}` : "No class limit"}
                {p.maxHotelStarRating ? ` · Max ${p.maxHotelStarRating}-star hotel` : ""}
                {" "}
                <span className="text-xs text-ink-faint">({scopeLabel(p.scope)})</span>
              </span>
              <Badge tone={p.status === "Active" ? "positive" : "neutral"}>{p.status}</Badge>
            </div>
            {p.categoryCaps.length > 0 && (
              <p className="mt-1 text-xs text-ink-faint">
                Caps: {p.categoryCaps.map((c) => `${c.category} ₹${c.maxAmount.toLocaleString("en-IN")}`).join(", ")}
              </p>
            )}
          </li>
        ))}
        {policies.data?.length === 0 && <p className="text-xs text-ink-faint">No expense/travel policy tiers defined yet.</p>}
      </ul>
    </Card>
  );
}
