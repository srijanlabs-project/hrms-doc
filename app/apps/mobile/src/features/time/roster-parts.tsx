import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Check, Search, Undo2 } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Notice, Sheet, StatusBadge, Textarea, useToast } from "@/ui/kit";
import { DecideButtons, errMsg, fmtClock, fmtDayLong, fmtFull, type Colleague, type DecideTarget } from "./time-shared";

export interface Shift {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  crossMidnight: boolean;
  plannedMinutes: number;
  graceMinutes: number;
  isActive: boolean;
}

export interface RosterDay {
  entryId: string | null;
  date: string;
  shiftId: string | null;
  shiftName: string | null;
  status: string;
  source: "Roster" | "Default" | "Unassigned";
}

export interface Swap {
  id: string;
  rosterEntryId: string;
  requestedByEmployeeId: string;
  counterpartEmployeeId: string;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export const shiftTimes = (s: Shift | undefined) => (s ? `${fmtClock(s.startTime)} – ${fmtClock(s.endTime)}${s.crossMidnight ? " (+1)" : ""}` : "");

/* ------------------------------ swap request ------------------------------ */

export function SwapRequestSheet({ day, shift, meId, colleagues, onClose }: { day: RosterDay | null; shift: Shift | undefined; meId: string; colleagues: Colleague[] | undefined; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (input: { entryId: string; counterpartEmployeeId: string; reason?: string }) =>
      apiPost(`/workforce/roster/entries/${input.entryId}/swap-requests`, { counterpartEmployeeId: input.counterpartEmployeeId, ...(input.reason ? { reason: input.reason } : {}) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["time", "swaps"] });
      toast.success("Swap request sent to your manager");
      onClose();
    },
  });

  useEffect(() => {
    if (!day) return;
    setQuery("");
    setPick(null);
    setReason("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day?.entryId]);

  const others = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (colleagues ?? []).filter((c) => c.id !== meId && (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || (c.department ?? "").toLowerCase().includes(q)));
  }, [colleagues, meId, query]);

  const submit = () => {
    setTouched(true);
    if (!day?.entryId || !pick) return;
    create.mutate({ entryId: day.entryId, counterpartEmployeeId: pick, reason: reason.trim() || undefined });
  };

  return (
    <Sheet open={!!day} onClose={() => !create.isPending && onClose()} title="Request a shift swap">
      {day && (
        <>
          <div className="rounded-2xl bg-brand-50/80 p-3">
            <p className="text-[13px] text-muted">Your shift</p>
            <p className="text-[15px] font-semibold">
              {fmtFull(day.date)} · {day.shiftName}
            </p>
            {shift && <p className="text-[13px] text-muted">{shiftTimes(shift)}</p>}
          </div>

          <Field label="Swap with" error={touched && !pick ? "Choose a colleague to swap with." : undefined}>
            <div className="space-y-2">
              <div className="relative">
                <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or department" className="pl-10" aria-label="Search colleagues" />
              </div>
              <div className="max-h-56 overflow-y-auto rounded-2xl border border-line bg-white/70" role="radiogroup" aria-label="Colleagues">
                {!colleagues ? (
                  <p className="p-4 text-center text-[13px] text-muted">Loading colleagues…</p>
                ) : others.length === 0 ? (
                  <p className="p-4 text-center text-[13px] text-muted">No colleagues match "{query}".</p>
                ) : (
                  others.map((c) => (
                    <button key={c.id} role="radio" aria-checked={pick === c.id} onClick={() => setPick(c.id)} className="flex min-h-12 w-full items-center gap-3 border-b border-line/60 px-3 py-2 text-left last:border-0 active:bg-brand-50">
                      <Avatar name={c.name} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{c.name}</span>
                        <span className="block truncate text-[12px] text-muted">{c.department ?? c.code}</span>
                      </span>
                      {pick === c.id && <Check size={18} className="text-brand-700" />}
                    </button>
                  ))
                )}
              </div>
            </div>
          </Field>

          <Field label="Reason (optional)" hint={`${reason.length}/300`}>
            <Textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Doctor's appointment that morning" />
          </Field>
          <Notice>Your manager approves the swap. The shift moves to your colleague only once it's approved.</Notice>
          {create.error && <Notice tone="red">{errMsg(create.error)}</Notice>}
          <Button block loading={create.isPending} onClick={submit}>
            Send swap request
          </Button>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------- swap cards ------------------------------- */

export interface SwapView {
  swap: Swap;
  requester: string;
  counterpart: string;
  /** Date / shift of the roster entry, when it can be resolved from data this user is allowed to read. */
  when: string | null;
  shiftName: string | null;
}

/** My swap requests (incl. ones where a colleague asked to swap with me) with withdraw. */
export function MySwapCard({ v, meId }: { v: SwapView; meId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const mine = v.swap.requestedByEmployeeId === meId;

  const withdraw = useMutation({
    mutationFn: () => apiPost(`/workforce/roster/swap-requests/${v.swap.id}/withdraw`),
    onSuccess: () => {
      toast.success("Swap request withdrawn");
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: ["time", "swaps"] });
    },
    onError: (e) => {
      toast.error(errMsg(e));
      void qc.invalidateQueries({ queryKey: ["time", "swaps"] });
    },
  });

  return (
    <Card className="space-y-2.5">
      <div className="flex items-start gap-3">
        <Avatar name={mine ? v.counterpart : v.requester} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">{mine ? `You asked ${v.counterpart} to swap` : `${v.requester} asked to swap with you`}</p>
          <p className="text-[13px] text-muted">{v.when ? `${fmtDayLong(v.when)}${v.shiftName ? ` · ${v.shiftName}` : ""}` : `Requested ${fmtDate(v.swap.createdAt, { day: "numeric", month: "short" })}`}</p>
        </div>
        <StatusBadge status={v.swap.status} />
      </div>
      {v.swap.reason && <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-[13px] text-ink/80">"{v.swap.reason}"</p>}
      {v.swap.decisionNote && (
        <Notice tone={v.swap.status === "Rejected" ? "red" : "blue"}>
          <span className="font-semibold">Manager's note: </span>
          {v.swap.decisionNote}
        </Notice>
      )}
      {v.swap.status === "Pending" && !mine && <p className="text-[12px] text-muted">Waiting for {v.requester}'s manager to decide.</p>}
      {v.swap.status === "Pending" &&
        mine &&
        (confirm ? (
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" className="h-11" onClick={() => setConfirm(false)} disabled={withdraw.isPending}>
              Keep it
            </Button>
            <Button variant="danger" className="h-11" loading={withdraw.isPending} onClick={() => withdraw.mutate()}>
              Yes, withdraw
            </Button>
          </div>
        ) : (
          <Button variant="secondary" className="h-11" block onClick={() => setConfirm(true)}>
            <Undo2 size={16} /> Withdraw request
          </Button>
        ))}
    </Card>
  );
}

/** Pending swap awaiting the manager's decision. */
export function TeamSwapCard({ v, onDecide }: { v: SwapView; onDecide: (t: DecideTarget) => void }) {
  const target = (decision: "approve" | "reject"): DecideTarget => ({
    basePath: `/workforce/roster/swap-requests/${v.swap.id}`,
    requesterName: v.requester,
    summary: `Swap ${v.when ? fmtDayLong(v.when) : "shift"} with ${v.counterpart}`,
    decision,
  });
  return (
    <Card className="space-y-2.5">
      <div className="flex items-start gap-3">
        <Avatar name={v.requester} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">{v.requester}</p>
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <ArrowLeftRight size={14} /> wants to swap with {v.counterpart}
          </p>
        </div>
        <Badge tone="amber">Pending</Badge>
      </div>
      <p className="text-[13px] text-ink/80">{v.when ? `${fmtDayLong(v.when)}${v.shiftName ? ` · ${v.shiftName}` : ""}` : "Shift date is only visible to HR — ask the requester if unsure."}</p>
      {v.swap.reason && <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-[13px] text-ink/80">"{v.swap.reason}"</p>}
      <DecideButtons onApprove={() => onDecide(target("approve"))} onReject={() => onDecide(target("reject"))} />
    </Card>
  );
}

export const NoSwaps = ({ team }: { team?: boolean }) => (
  <Card>
    <EmptyState icon={<ArrowLeftRight size={26} />} title={team ? "No swaps waiting" : "No swap requests"} hint={team ? "When someone on your team asks to swap a shift, it shows up here for your decision." : "Open a shift on the My shifts tab and tap Swap to ask a colleague to take it."} />
  </Card>
);
