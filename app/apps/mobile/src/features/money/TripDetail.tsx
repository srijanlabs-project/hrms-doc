import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, Bed, Bus, Car, MapPin, Plane, Plus, Trash2, Train, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet, apiPost, api } from "@/lib/api/client";
import { fmtDate, fmtMoney, fmtTime } from "@/lib/format";
import { Button, Card, EmptyState, Notice, Sheet, Skeleton, useToast } from "@/ui/kit";
import { AddSegmentSheet, type Segment } from "./TripForms";
import { DetailRow, errText, fmtRange, inclusiveDays, LoadError, Status, tripTypeLabel, type Trip } from "./shared";

const MODE_ICON: Record<string, JSX.Element> = {
  Flight: <Plane size={18} />,
  Train: <Train size={18} />,
  Bus: <Bus size={18} />,
  Car: <Car size={18} />,
  Hotel: <Bed size={18} />,
  Other: <MapPin size={18} />,
};

interface Settlement {
  travelRequestId: string;
  totalAdvance: number;
  totalExpenses: number;
  netAmount: number;
  netDirection: "EmployeeOwesCompany" | "CompanyOwesEmployee" | "Settled";
}

export function TripDetailSheet({ trip, onClose }: { trip: Trip | null; onClose: () => void }) {
  if (!trip) return null;
  return (
    <Sheet open onClose={onClose} title={`${trip.origin} → ${trip.destination}`}>
      <TripBody trip={trip} onClose={onClose} />
    </Sheet>
  );
}

function TripBody({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const [confirming, setConfirming] = useState(false);

  const cancel = useMutation({
    mutationFn: () => apiPost(`/travel/requests/${trip.id}/cancel`),
    onSuccess: () => {
      toast.success("Trip request cancelled");
      void qc.invalidateQueries({ queryKey: ["travel"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      onClose();
    },
    onError: (e) => {
      setConfirming(false);
      toast.error(errText(e, "Couldn't cancel the request."));
    },
  });

  const open = trip.status === "Pending" || trip.status === "Approved";
  const days = inclusiveDays(trip.startDate, trip.endDate);
  return (
    <>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] text-muted">{tripTypeLabel(trip.tripType)} trip</p>
            <p className="mt-0.5 text-[17px] font-semibold">{fmtRange(trip.startDate, trip.endDate)}</p>
            <p className="text-[13px] text-muted">{days} {days === 1 ? "day" : "days"}</p>
          </div>
          <Status status={trip.status} />
        </div>
      </Card>

      {trip.status === "Rejected" && <Notice tone="red"><span className="font-semibold">Reason: </span>{trip.decisionNote || "No reason was given."}</Notice>}
      {trip.status !== "Rejected" && trip.decisionNote && <Notice><span className="font-semibold">Approver note: </span>{trip.decisionNote}</Notice>}
      {trip.status === "Cancelled" && <Notice>This trip was cancelled. Any advance that was still waiting for approval was closed automatically, and the itinerary can no longer be changed.</Notice>}
      {trip.status === "Pending" && <Notice>Waiting for your manager's approval. You can already plan the itinerary below.</Notice>}

      <div className="divide-y divide-line/70">
        <DetailRow label="Route">{trip.origin} → {trip.destination}</DetailRow>
        {trip.estimatedCost != null && <DetailRow label="Estimated cost">{fmtMoney(trip.estimatedCost)}</DetailRow>}
        {trip.purpose && <DetailRow label="Purpose">{trip.purpose}</DetailRow>}
        <DetailRow label="Requested">{fmtDate(trip.createdAt)}</DetailRow>
        {trip.decidedAt && <DetailRow label="Decided">{fmtDate(trip.decidedAt)}</DetailRow>}
        {trip.completedAt && <DetailRow label="Completed">{fmtDate(trip.completedAt)}</DetailRow>}
      </div>

      {open && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={() => nav(`/advances?trip=${trip.id}`)}><Banknote size={18} /> Advance</Button>
          <Button variant="secondary" onClick={() => nav(`/per-diem?trip=${trip.id}`)}><UtensilsCrossed size={18} /> Per diem</Button>
        </div>
      )}

      <Itinerary trip={trip} editable={open} />

      {(trip.status === "Approved" || trip.status === "Completed") && <SettlementCard tripId={trip.id} />}

      {trip.status === "Pending" &&
        (confirming ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Keep request</Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>Yes, cancel</Button>
          </div>
        ) : (
          <Button block variant="secondary" onClick={() => setConfirming(true)}>Cancel this request</Button>
        ))}
    </>
  );
}

/* ------------------------------ itinerary ------------------------------ */

function Itinerary({ trip, editable }: { trip: Trip; editable: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["travel", "itinerary", trip.id], queryFn: () => apiGet<Segment[]>(`/travel/requests/${trip.id}/itinerary`) });
  const segments = [...(q.data ?? [])].sort((a, b) => a.sequence - b.sequence);

  const remove = useMutation({
    mutationFn: (id: string) => api(`/travel/requests/${trip.id}/itinerary/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Leg removed");
      setRemoving(null);
      void qc.invalidateQueries({ queryKey: ["travel", "itinerary", trip.id] });
    },
    onError: (e) => {
      setRemoving(null);
      toast.error(errText(e, "Couldn't remove the leg."));
    },
  });

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">Itinerary</h3>
        {editable && (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}><Plus size={16} /> Add leg</Button>
        )}
      </div>
      {warning && <Notice tone="amber"><span className="font-semibold">Policy note: </span>{warning}</Notice>}
      {q.isLoading ? (
        <Skeleton className="h-16" />
      ) : q.isError ? (
        <LoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : segments.length === 0 ? (
        <p className="rounded-2xl bg-brand-50/70 px-4 py-4 text-center text-[13px] text-muted">{editable ? "No legs yet — add flights, trains and stays to plan the trip." : "No itinerary was added."}</p>
      ) : (
        <ul className="space-y-2">
          {segments.map((s) => (
            <li key={s.id} className="glass rounded-2xl p-3">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{MODE_ICON[s.mode] ?? MODE_ICON.Other}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{s.mode === "Hotel" ? s.fromLocation : `${s.fromLocation} → ${s.toLocation}`}</p>
                  <p className="text-[13px] text-muted">
                    {fmtDate(s.departAt, { day: "numeric", month: "short" })}, {fmtTime(s.departAt)}
                    {s.arriveAt ? ` → ${fmtTime(s.arriveAt)}` : ""}
                  </p>
                  <p className="text-[12px] text-muted">
                    {[s.travelClass && s.travelClass.replace(/([a-z])([A-Z])/g, "$1 $2"), s.hotelStarRating && `${s.hotelStarRating}★`, s.bookingReference && `Ref ${s.bookingReference}`].filter(Boolean).join(" · ")}
                  </p>
                  {s.notes && <p className="mt-1 text-[13px] text-ink/80">{s.notes}</p>}
                </div>
                {editable && removing !== s.id && (
                  <button aria-label={`Remove leg ${s.sequence}`} onClick={() => setRemoving(s.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted active:bg-red-50 active:text-red-600">
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
              {removing === s.id && (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <Button size="sm" variant="secondary" onClick={() => setRemoving(null)}>Keep</Button>
                  <Button size="sm" variant="danger" loading={remove.isPending} onClick={() => remove.mutate(s.id)}>Remove leg</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <AddSegmentSheet trip={trip} nextSequence={(segments.at(-1)?.sequence ?? 0) + 1} open={adding} onClose={() => setAdding(false)} onAdded={setWarning} />
    </section>
  );
}

/* ------------------------------ settlement ------------------------------ */

function SettlementCard({ tripId }: { tripId: string }) {
  const q = useQuery({ queryKey: ["travel", "settlement", tripId], queryFn: () => apiGet<Settlement>(`/travel/requests/${tripId}/settlement`) });
  return (
    <section className="space-y-2.5">
      <h3 className="text-[15px] font-semibold">Settlement</h3>
      {q.isLoading ? (
        <Skeleton className="h-28" />
      ) : q.isError ? (
        <LoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <EmptyState title="No settlement yet" />
      ) : (
        <Card>
          <div className="divide-y divide-line/70">
            <DetailRow label="Advance received">{fmtMoney(q.data.totalAdvance)}</DetailRow>
            <DetailRow label="Approved expenses">{fmtMoney(q.data.totalExpenses)}</DetailRow>
          </div>
          <div className="mt-2 rounded-xl bg-brand-50/80 px-3.5 py-3">
            <p className="text-[13px] text-muted">
              {q.data.netDirection === "CompanyOwesEmployee" ? "Company owes you" : q.data.netDirection === "EmployeeOwesCompany" ? "You owe the company" : "All settled"}
            </p>
            <p className={`text-[22px] font-bold tabular-nums ${q.data.netDirection === "EmployeeOwesCompany" ? "text-[#8a5a0b]" : "text-brand-800"}`}>{fmtMoney(q.data.netAmount)}</p>
          </div>
          <p className="mt-2 text-[12px] text-muted">Counts only advances that are approved or paid out and expense claims linked to this trip that are approved or paid. Updated live.</p>
        </Card>
      )}
    </section>
  );
}
