import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiGet, apiPost, ApiError } from "@/lib/api/client";
import { fmtDate, fmtMoney } from "@/lib/format";
import { SelectInput } from "@/features/leave/fields";
import { Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, Sheet, useToast } from "@/ui/kit";
import { DetailRow, errText, fmtRange, LoadError, numStr, Progress, Status, type Trip } from "./shared";

interface Advance {
  id: string;
  travelRequestId: string;
  requestedAmount: number;
  approvedAmount: number | null;
  recoveredAmount: number;
  status: "Requested" | "Approved" | "Rejected" | "Disbursed" | string;
  decisionNote: string | null;
  decidedAt: string | null;
  disbursedAt: string | null;
  createdAt: string;
}

const outstanding = (a: Advance) => (a.status === "Disbursed" ? Math.max(0, (a.approvedAmount ?? 0) - a.recoveredAmount) : 0);

const STATUS_HELP: Record<string, string> = {
  Requested: "Waiting for your trip approver to review this advance.",
  Approved: "Approved — finance will pay it out. You'll be notified once it's disbursed.",
  Disbursed: "Paid out to you. It's recovered against your trip expenses or payroll.",
  Rejected: "This advance wasn't approved.",
};

export function AdvancesScreen() {
  const [params, setParams] = useSearchParams();
  const [requesting, setRequesting] = useState(!!params.get("trip"));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const adv = useQuery({ queryKey: ["travel", "advances"], queryFn: () => apiGet<Advance[]>("/travel/advances/my"), refetchOnMount: "always" });
  const trips = useQuery({ queryKey: ["travel", "mine"], queryFn: () => apiGet<Trip[]>("/travel/requests/my") });

  const tripById = useMemo(() => new Map((trips.data ?? []).map((t) => [t.id, t])), [trips.data]);
  const list = useMemo(() => [...(adv.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [adv.data]);
  const selected = list.find((a) => a.id === selectedId) ?? null;
  const totals = useMemo(() => {
    const sum = (f: (a: Advance) => number) => list.reduce((s, a) => s + f(a), 0);
    return {
      asked: sum((a) => (a.status === "Requested" ? a.requestedAmount : 0)),
      toRecover: sum(outstanding),
      recovered: sum((a) => a.recoveredAmount),
    };
  }, [list]);

  const closeRequest = () => {
    setRequesting(false);
    if (params.has("trip")) setParams({}, { replace: true });
  };

  return (
    <Screen
      title="Travel advances"
      back
      right={
        <button aria-label="Request an advance" onClick={() => setRequesting(true)} className="mr-1 grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-brand-800 active:bg-brand-200">
          <Plus size={22} />
        </button>
      }
    >
      {adv.isLoading ? (
        <LoadingList rows={4} />
      ) : adv.isError ? (
        <LoadError error={adv.error} onRetry={() => void adv.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<Banknote size={26} />} title="No advances yet" hint="Need cash upfront for a trip? Request an advance against an approved or pending trip." action={<Button onClick={() => setRequesting(true)}><Plus size={18} /> Request advance</Button>} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: "Awaiting", value: totals.asked, cls: "text-[#8a5a0b]" },
              { label: "To recover", value: totals.toRecover, cls: "text-brand-700" },
              { label: "Recovered", value: totals.recovered, cls: "text-ink" },
            ].map((t) => (
              <div key={t.label} className="glass rounded-2xl p-3">
                <p className="text-[12px] font-medium text-muted">{t.label}</p>
                <p className={`mt-0.5 truncate text-[16px] font-bold tabular-nums ${t.cls}`}>{fmtMoney(t.value)}</p>
              </div>
            ))}
          </div>
          <ListCard>
            {list.map((a) => {
              const trip = tripById.get(a.travelRequestId);
              return (
                <ListRow
                  key={a.id}
                  icon={<Banknote size={18} />}
                  title={trip ? `Trip to ${trip.destination}` : "Travel advance"}
                  subtitle={`Requested ${fmtDate(a.createdAt, { day: "numeric", month: "short" })}`}
                  meta={
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[15px] font-semibold tabular-nums">{fmtMoney(a.status === "Requested" || a.status === "Rejected" ? a.requestedAmount : (a.approvedAmount ?? a.requestedAmount))}</span>
                      <Status status={a.status} />
                    </div>
                  }
                  onClick={() => setSelectedId(a.id)}
                />
              );
            })}
          </ListCard>
        </>
      )}

      <RequestSheet open={requesting && !trips.isLoading} onClose={closeRequest} trips={trips.data ?? []} presetTripId={params.get("trip")} />
      <AdvanceSheet advance={selected} trip={selected ? tripById.get(selected.travelRequestId) : undefined} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

/* ------------------------------ request ------------------------------ */

function RequestSheet({ open, onClose, trips, presetTripId }: { open: boolean; onClose: () => void; trips: Trip[]; presetTripId: string | null }) {
  const eligible = trips.filter((t) => t.status === "Pending" || t.status === "Approved");
  return (
    <Sheet open={open} onClose={onClose} title="Request an advance">
      <RequestForm eligible={eligible} presetTripId={presetTripId} onDone={onClose} />
    </Sheet>
  );
}

function RequestForm({ eligible, presetTripId, onDone }: { eligible: Trip[]; presetTripId: string | null; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const [tripId, setTripId] = useState(eligible.find((t) => t.id === presetTripId)?.id ?? eligible[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const trip = eligible.find((t) => t.id === tripId);

  const request = useMutation({
    mutationFn: () => apiPost(`/travel/advances?travelRequestId=${encodeURIComponent(tripId)}`, { requestedAmount: Number(amount) }),
    onSuccess: () => {
      toast.success("Advance requested");
      void qc.invalidateQueries({ queryKey: ["travel"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      onDone();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload.fieldErrors?.[0]) setFieldError(e.payload.fieldErrors[0].message);
      setError(errText(e, "Couldn't send the request. Try again."));
    },
  });

  if (eligible.length === 0) {
    return (
      <>
        <EmptyState title="No trip to attach it to" hint="An advance is requested against a trip. Create a trip request first." />
        <Button block onClick={() => { onDone(); nav("/travel?new=1"); }}>Plan a trip</Button>
      </>
    );
  }

  const submit = () => {
    setError(null);
    setFieldError(undefined);
    if (!(Number(amount) > 0)) return setFieldError("Enter an amount greater than 0.");
    request.mutate();
  };

  return (
    <>
      {error && <Notice tone="red">{error}</Notice>}
      <Field label="Trip">
        <SelectInput value={tripId} onChange={(e) => setTripId(e.target.value)}>
          {eligible.map((t) => <option key={t.id} value={t.id}>{t.origin} → {t.destination} · {fmtRange(t.startDate, t.endDate)}</option>)}
        </SelectInput>
      </Field>
      <Field label="Amount needed (₹)" error={fieldError} hint={trip?.estimatedCost ? `Estimated trip cost: ${fmtMoney(trip.estimatedCost)}` : undefined}>
        <Input inputMode="decimal" value={amount} onChange={(e) => { setAmount(numStr(e.target.value)); setFieldError(undefined); }} placeholder="0" />
      </Field>
      <Notice>Your approver may approve a lower amount. Whatever isn't spent is settled against your trip expenses or payroll.</Notice>
      <Button block loading={request.isPending} onClick={submit}>Request advance</Button>
    </>
  );
}

/* ------------------------------ detail ------------------------------ */

function AdvanceSheet({ advance, trip, onClose }: { advance: Advance | null; trip: Trip | undefined; onClose: () => void }) {
  if (!advance) return null;
  const owed = outstanding(advance);
  const approved = advance.approvedAmount ?? 0;
  return (
    <Sheet open onClose={onClose} title={trip ? `Advance · ${trip.destination}` : "Travel advance"}>
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtMoney(advance.status === "Requested" || advance.status === "Rejected" ? advance.requestedAmount : approved)}</p>
          <Status status={advance.status} />
        </div>
        {advance.status === "Disbursed" && (
          <div className="mt-3 space-y-1.5">
            <Progress value={advance.recoveredAmount} max={approved} label="Recovered so far" />
            <p className="text-[12px] text-muted">{fmtMoney(advance.recoveredAmount)} recovered · {fmtMoney(owed)} still to recover</p>
          </div>
        )}
      </Card>
      {STATUS_HELP[advance.status] && <Notice tone={advance.status === "Rejected" ? "red" : "blue"}>{STATUS_HELP[advance.status]}</Notice>}
      {advance.decisionNote && <Notice tone={advance.status === "Rejected" ? "red" : "blue"}><span className="font-semibold">Approver note: </span>{advance.decisionNote}</Notice>}
      <div className="divide-y divide-line/70">
        {trip && <DetailRow label="Trip">{trip.origin} → {trip.destination}</DetailRow>}
        {trip && <DetailRow label="Dates">{fmtRange(trip.startDate, trip.endDate)}</DetailRow>}
        <DetailRow label="Requested">{fmtMoney(advance.requestedAmount)}</DetailRow>
        {advance.approvedAmount != null && <DetailRow label="Approved">{fmtMoney(advance.approvedAmount)}</DetailRow>}
        {advance.status === "Disbursed" && <DetailRow label="Recovered">{fmtMoney(advance.recoveredAmount)}</DetailRow>}
        {advance.status === "Disbursed" && <DetailRow label="Outstanding">{fmtMoney(owed)}</DetailRow>}
        <DetailRow label="Requested on">{fmtDate(advance.createdAt)}</DetailRow>
        {advance.decidedAt && <DetailRow label="Decided">{fmtDate(advance.decidedAt)}</DetailRow>}
        {advance.disbursedAt && <DetailRow label="Paid out">{fmtDate(advance.disbursedAt)}</DetailRow>}
      </div>
    </Sheet>
  );
}
