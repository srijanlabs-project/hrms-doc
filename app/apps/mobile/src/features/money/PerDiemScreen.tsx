import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, UtensilsCrossed } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet, apiPost, ApiError } from "@/lib/api/client";
import { fmtDate, fmtMoney } from "@/lib/format";
import { SelectInput } from "@/features/leave/fields";
import { Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, Segmented, Sheet, useToast } from "@/ui/kit";
import { DetailRow, errText, fmtRange, inclusiveDays, LoadError, numStr, Status, type Trip } from "./shared";

interface Policy {
  id: string;
  category: string;
  dailyRate: number;
  active: boolean;
  scope: "Tenant" | "Grade" | "Designation" | "Department" | string;
  cityTier: "Metro" | "Tier1" | "Tier2" | null;
}

interface Claim {
  id: string;
  policyId: string;
  travelRequestId: string | null;
  numberOfDays: number;
  computedAmount: number;
  status: "Pending" | "Approved" | "Rejected" | "Paid" | string;
  decisionNote: string | null;
  decidedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  policy: { id: string; category: string; dailyRate: number };
}

const CATEGORY_LABEL: Record<string, string> = { Domestic: "Domestic", International: "International", Other: "Other" };
const TIER_LABEL: Record<string, string> = { "": "Standard", Metro: "Metro city", Tier1: "Tier 1 city", Tier2: "Tier 2 city" };

type Filter = "all" | "open" | "done";

export function PerDiemScreen() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [creating, setCreating] = useState(!!params.get("trip"));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const claims = useQuery({ queryKey: ["perdiem", "mine"], queryFn: () => apiGet<Claim[]>("/expense/per-diem-claims/my"), refetchOnMount: "always" });
  const policies = useQuery({ queryKey: ["perdiem", "policies"], queryFn: () => apiGet<Policy[]>("/expense/per-diem-policies") });
  const trips = useQuery({ queryKey: ["travel", "mine"], queryFn: () => apiGet<Trip[]>("/travel/requests/my") });

  const list = useMemo(() => [...(claims.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [claims.data]);
  const totals = useMemo(() => {
    const sum = (st: string[]) => list.filter((c) => st.includes(c.status)).reduce((s, c) => s + c.computedAmount, 0);
    return { pending: sum(["Pending"]), approved: sum(["Approved"]), paid: sum(["Paid"]) };
  }, [list]);
  const shown = list.filter((c) => (filter === "all" ? true : filter === "open" ? c.status === "Pending" || c.status === "Approved" : c.status === "Paid" || c.status === "Rejected"));
  const selected = list.find((c) => c.id === selectedId) ?? null;
  const tripById = useMemo(() => new Map((trips.data ?? []).map((t) => [t.id, t])), [trips.data]);

  const closeNew = () => {
    setCreating(false);
    if (params.has("trip")) setParams({}, { replace: true });
  };
  const ready = !policies.isLoading && !trips.isLoading;

  return (
    <Screen
      title="Per-diem claims"
      back
      right={
        <button aria-label="New per-diem claim" onClick={() => setCreating(true)} className="mr-1 grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-brand-800 active:bg-brand-200">
          <Plus size={22} />
        </button>
      }
    >
      {claims.isLoading ? (
        <LoadingList rows={4} />
      ) : claims.isError ? (
        <LoadError error={claims.error} onRetry={() => void claims.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<UtensilsCrossed size={26} />} title="No per-diem claims" hint="Claim your daily allowance for days spent travelling — the amount is worked out from your company's rate." action={<Button onClick={() => setCreating(true)}><Plus size={18} /> New claim</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: "Pending", value: totals.pending, cls: "text-[#8a5a0b]" },
              { label: "Approved", value: totals.approved, cls: "text-brand-700" },
              { label: "Paid", value: totals.paid, cls: "text-ink" },
            ].map((t) => (
              <div key={t.label} className="glass rounded-2xl p-3">
                <p className="text-[12px] font-medium text-muted">{t.label}</p>
                <p className={`mt-0.5 truncate text-[16px] font-bold tabular-nums ${t.cls}`}>{fmtMoney(t.value)}</p>
              </div>
            ))}
          </div>
          <Segmented<Filter> value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "open", label: "Open" }, { value: "done", label: "Closed" }]} />
          {shown.length === 0 ? (
            <EmptyState title="Nothing here" hint="No claims match this filter." />
          ) : (
            <ListCard>
              {shown.map((c) => (
                <ListRow
                  key={c.id}
                  icon={<UtensilsCrossed size={18} />}
                  title={`${CATEGORY_LABEL[c.policy.category] ?? c.policy.category} · ${c.numberOfDays} ${c.numberOfDays === 1 ? "day" : "days"}`}
                  subtitle={`${fmtMoney(c.policy.dailyRate)}/day · ${fmtDate(c.createdAt, { day: "numeric", month: "short" })}`}
                  meta={
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[15px] font-semibold tabular-nums">{fmtMoney(c.computedAmount)}</span>
                      <Status status={c.status} />
                    </div>
                  }
                  onClick={() => setSelectedId(c.id)}
                />
              ))}
            </ListCard>
          )}
        </>
      )}

      <NewClaimSheet open={creating && ready} onClose={closeNew} policies={policies.data ?? []} policiesError={policies.isError ? errText(policies.error) : null} trips={trips.data ?? []} presetTripId={params.get("trip")} />
      <ClaimSheet claim={selected} trip={selected?.travelRequestId ? tripById.get(selected.travelRequestId) : undefined} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

/* ------------------------------ new claim ------------------------------ */

/** Mirrors the server's most-specific-wins lookup for the parts the app can see: tier row beats the tier-agnostic row. Grade/department-scoped overrides can't be resolved client-side, so the preview says so. */
function previewRate(policies: Policy[], category: string, tier: string): { rate: number | null; mayDiffer: boolean } {
  const mine = policies.filter((p) => p.active && p.category === category);
  const tenant = (t: string) => mine.find((p) => p.scope === "Tenant" && (p.cityTier ?? "") === t);
  const hit = (tier && tenant(tier)) || tenant("");
  return { rate: hit?.dailyRate ?? null, mayDiffer: mine.some((p) => p.scope !== "Tenant") };
}

function NewClaimSheet(props: { open: boolean; onClose: () => void; policies: Policy[]; policiesError: string | null; trips: Trip[]; presetTripId: string | null }) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title="New per-diem claim">
      <NewClaimForm {...props} />
    </Sheet>
  );
}

function NewClaimForm({ onClose, policies, policiesError, trips, presetTripId }: { onClose: () => void; policies: Policy[]; policiesError: string | null; trips: Trip[]; presetTripId: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const categories = useMemo(() => [...new Set(policies.filter((p) => p.active).map((p) => p.category))], [policies]);
  const linkable = trips.filter((t) => t.status === "Approved" || t.status === "Completed" || t.status === "Pending");
  const preset = linkable.find((t) => t.id === presetTripId);

  const [category, setCategory] = useState(categories[0] ?? "Domestic");
  const [tier, setTier] = useState("");
  const [tripId, setTripId] = useState(preset?.id ?? "");
  const [days, setDays] = useState(preset ? String(inclusiveDays(preset.startDate, preset.endDate)) : "1");
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [daysError, setDaysError] = useState<string | undefined>();
  const [done, setDone] = useState<Claim | null>(null);

  const tiers = useMemo(() => {
    const set = new Set<string>(policies.filter((p) => p.active && p.category === category).map((p) => p.cityTier ?? ""));
    return ["", "Metro", "Tier1", "Tier2"].filter((t) => set.has(t));
  }, [policies, category]);
  const effectiveTier = tiers.includes(tier) ? tier : (tiers[0] ?? "");
  const { rate, mayDiffer } = previewRate(policies, category, effectiveTier);
  const n = Number(days);
  const validDays = Number.isInteger(n) && n >= 1;

  const submit = useMutation({
    mutationFn: () =>
      apiPost<Claim>("/expense/per-diem-claims", {
        category,
        ...(effectiveTier ? { cityTier: effectiveTier } : {}),
        numberOfDays: n,
        ...(tripId ? { travelRequestId: tripId } : {}),
      }),
    onSuccess: (claim) => {
      void qc.invalidateQueries({ queryKey: ["perdiem"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success("Per-diem claim submitted");
      setDone(claim);
    },
    onError: (e) => {
      setNotFound(e instanceof ApiError && e.status === 404);
      if (e instanceof ApiError && e.payload.fieldErrors?.[0]) setDaysError(e.payload.fieldErrors[0].message);
      setError(errText(e, "Couldn't submit the claim. Try again."));
    },
  });

  if (done) {
    return (
      <>
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 size={30} /></span>
          <p className="text-[17px] font-semibold">Claim submitted</p>
          <p className="text-[15px] font-medium tabular-nums">{fmtMoney(done.computedAmount)}</p>
          <p className="text-[13px] text-muted">{done.numberOfDays} {done.numberOfDays === 1 ? "day" : "days"} × {fmtMoney(done.policy.dailyRate)} · sent to your approver</p>
        </div>
        <Button block onClick={onClose}>Done</Button>
      </>
    );
  }

  if (policiesError) return <Notice tone="red">{policiesError}</Notice>;
  if (categories.length === 0) {
    return <EmptyState title="No per-diem rates yet" hint="Your company hasn't set up a daily allowance. Ask HR to configure one." />;
  }

  const onSubmit = () => {
    setError(null);
    setNotFound(false);
    setDaysError(undefined);
    if (!validDays) return setDaysError("Enter a whole number of days, at least 1.");
    submit.mutate();
  };

  return (
    <>
      {error && (
        <Notice tone="red">
          {error}
          {notFound && <span className="mt-1 block text-[12px] opacity-80">No rate matches this destination type and city class. Try a different one or contact HR.</span>}
        </Notice>
      )}
      <Field label="Where did you travel?">
        <SelectInput value={category} onChange={(e) => { setCategory(e.target.value); setTier(""); }}>
          {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</option>)}
        </SelectInput>
      </Field>
      {tiers.length > 1 && (
        <Field label="City class" hint="Larger cities usually have a higher daily rate.">
          <SelectInput value={effectiveTier} onChange={(e) => setTier(e.target.value)}>
            {tiers.map((t) => <option key={t || "std"} value={t}>{TIER_LABEL[t]}</option>)}
          </SelectInput>
        </Field>
      )}
      <Field label="Trip (optional)">
        <SelectInput
          value={tripId}
          onChange={(e) => {
            setTripId(e.target.value);
            const t = linkable.find((x) => x.id === e.target.value);
            if (t) setDays(String(inclusiveDays(t.startDate, t.endDate)));
          }}
        >
          <option value="">Not linked to a trip</option>
          {linkable.map((t) => <option key={t.id} value={t.id}>{t.origin} → {t.destination} · {fmtRange(t.startDate, t.endDate)}</option>)}
        </SelectInput>
      </Field>
      <Field label="Number of days" error={daysError}>
        <Input inputMode="numeric" value={days} onChange={(e) => { setDays(numStr(e.target.value).split(".")[0] ?? ""); setDaysError(undefined); }} placeholder="1" />
      </Field>

      <Card className="bg-brand-50/60">
        {rate != null ? (
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[12px] text-muted">Estimated claim</p>
              <p className="text-[22px] font-bold tabular-nums text-brand-800">{validDays ? fmtMoney(rate * n) : "—"}</p>
            </div>
            <p className="text-right text-[13px] text-muted">{fmtMoney(rate)} per day</p>
          </div>
        ) : (
          <p className="text-[13px] text-muted">The daily rate is worked out when you submit, based on your grade and department.</p>
        )}
        {rate != null && mayDiffer && <p className="mt-2 text-[12px] text-muted">Your final rate can differ if your grade or department has its own allowance.</p>}
      </Card>

      <Button block loading={submit.isPending} onClick={onSubmit}>Submit claim</Button>
    </>
  );
}

/* ------------------------------ detail ------------------------------ */

function ClaimSheet({ claim, trip, onClose }: { claim: Claim | null; trip: Trip | undefined; onClose: () => void }) {
  if (!claim) return null;
  return (
    <Sheet open onClose={onClose} title="Per-diem claim">
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtMoney(claim.computedAmount)}</p>
          <Status status={claim.status} />
        </div>
        <p className="mt-1 text-[13px] text-muted">{claim.numberOfDays} {claim.numberOfDays === 1 ? "day" : "days"} × {fmtMoney(claim.policy.dailyRate)}</p>
      </Card>
      {claim.status === "Rejected" && <Notice tone="red"><span className="font-semibold">Reason: </span>{claim.decisionNote || "No reason was given."}</Notice>}
      {claim.status !== "Rejected" && claim.decisionNote && <Notice><span className="font-semibold">Approver note: </span>{claim.decisionNote}</Notice>}
      {claim.status === "Pending" && <Notice>Waiting for your approver. The amount is fixed at the rate that applied when you submitted.</Notice>}
      <div className="divide-y divide-line/70">
        <DetailRow label="Destination">{CATEGORY_LABEL[claim.policy.category] ?? claim.policy.category}</DetailRow>
        {trip && <DetailRow label="Trip">{trip.origin} → {trip.destination}</DetailRow>}
        <DetailRow label="Daily rate">{fmtMoney(claim.policy.dailyRate)}</DetailRow>
        <DetailRow label="Days">{claim.numberOfDays}</DetailRow>
        <DetailRow label="Submitted">{fmtDate(claim.createdAt)}</DetailRow>
        {claim.decidedAt && <DetailRow label="Decided">{fmtDate(claim.decidedAt)}</DetailRow>}
        {claim.paidAt && <DetailRow label="Paid on">{fmtDate(claim.paidAt)}</DetailRow>}
      </div>
    </Sheet>
  );
}
