import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, DoorOpen } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { DateInput } from "@/features/time/time-fields";
import { Async, errMsg, useGet } from "@/features/workplace/shared";
import { Badge, Button, Card, Field, Notice, Screen, SectionTitle, Textarea, useToast } from "@/ui/kit";

interface Resignation {
  id: string;
  reason: string;
  proposedLastDay: string;
  approvedLastDay: string | null;
  noticePeriodDays: number;
  status: "Pending" | "Approved" | "Rejected" | "Withdrawn";
  decisionNote: string | null;
  createdAt: string;
}
interface Mine { noticePeriodDays: number; items: Resignation[] }
const KEY = ["exit", "resignation", "mine"];
const TONE: Record<string, "green" | "amber" | "red" | "gray"> = { Pending: "amber", Approved: "green", Rejected: "red", Withdrawn: "gray" };
const addDays = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b.slice(0, 10)}T00:00:00Z`).getTime() - new Date(`${a.slice(0, 10)}T00:00:00Z`).getTime()) / 86_400_000);

/** Resignation: submit with a reason and proposed last day, watch the status, withdraw while it's still open. */
export function ResignationScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useGet<Mine>(KEY, () => apiGet<Mine>("/exit/resignation/my"));
  const [reason, setReason] = useState("");
  const [lastDay, setLastDay] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: (b: { reason: string; proposedLastDay: string }) => apiPost("/exit/resignation", b),
    onSuccess: () => { toast.success("Resignation submitted."); setReason(""); setConfirm(false); void qc.invalidateQueries({ queryKey: KEY }); },
    onError: (e) => { setError(errMsg(e)); setConfirm(false); },
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => apiPost(`/exit/resignation/${id}/withdraw`),
    onSuccess: () => { toast.success("Resignation withdrawn."); void qc.invalidateQueries({ queryKey: KEY }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Screen title="Resignation" back>
      <Async<Mine> query={q} rows={3}>
        {({ noticePeriodDays, items }) => {
          const active = items.find((r) => r.status === "Pending" || r.status === "Approved");
          const earliest = addDays(todayIst(), noticePeriodDays);
          const short = lastDay && daysBetween(todayIst(), lastDay) < noticePeriodDays;
          return (
            <>
              <Card>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><CalendarClock size={22} /></span>
                  <div>
                    <p className="text-[12px] text-muted">Notice period</p>
                    <p className="text-[17px] font-semibold">{noticePeriodDays} days</p>
                  </div>
                </div>
              </Card>

              {active ? (
                <Card>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-semibold">Your resignation</p>
                    <Badge tone={TONE[active.status]}>{active.status}</Badge>
                  </div>
                  <p className="mt-2 text-[13px]">Proposed last day: <b>{fmtDate(active.proposedLastDay)}</b></p>
                  {active.approvedLastDay && <p className="text-[13px]">Agreed last day: <b>{fmtDate(active.approvedLastDay)}</b></p>}
                  <p className="mt-2 text-[13px] text-ink/80">“{active.reason}”</p>
                  {active.decisionNote && <p className="mt-1.5 text-[12px] text-muted">Note: {active.decisionNote}</p>}
                  <p className="mt-2 text-[12px] text-muted">{active.status === "Pending" ? "Waiting for your manager / HR to respond." : "HR will contact you about handover, clearance and final settlement."}</p>
                  <Button className="mt-3" block variant="outline" loading={withdraw.isPending} onClick={() => withdraw.mutate(active.id)}>Withdraw resignation</Button>
                </Card>
              ) : (
                <Card className="space-y-4">
                  <p className="text-[15px] font-semibold">Submit resignation</p>
                  <Field label="Proposed last working day" hint={`Policy minimum is ${fmtDate(earliest)} (${noticePeriodDays} days).`}>
                    <DateInput value={lastDay} min={todayIst()} onChange={(e) => setLastDay(e.target.value)} />
                  </Field>
                  {short && <Notice tone="amber">That's shorter than your notice period. HR may ask you to serve the full period or negotiate a buy-out.</Notice>}
                  <Field label="Reason"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="Tell us briefly why you're leaving" /></Field>
                  {error && <Notice tone="red">{error}</Notice>}
                  {confirm ? (
                    <div className="space-y-2">
                      <Notice tone="red">This notifies your manager and HR. You can withdraw it until it's processed.</Notice>
                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setConfirm(false)}>Go back</Button>
                        <Button className="flex-1" loading={submit.isPending} onClick={() => { setError(null); submit.mutate({ reason: reason.trim(), proposedLastDay: lastDay }); }}>Confirm</Button>
                      </div>
                    </div>
                  ) : (
                    <Button block disabled={!lastDay || reason.trim().length < 5} onClick={() => setConfirm(true)}><DoorOpen size={17} /> Review & submit</Button>
                  )}
                </Card>
              )}

              {items.filter((r) => r !== active).length > 0 && (
                <>
                  <SectionTitle>History</SectionTitle>
                  <div className="space-y-2">
                    {items.filter((r) => r !== active).map((r) => (
                      <Card key={r.id}>
                        <div className="flex items-center justify-between"><p className="text-[14px] font-medium">{fmtDate(r.createdAt)}</p><Badge tone={TONE[r.status]}>{r.status}</Badge></div>
                        <p className="mt-1 text-[12px] text-muted">Last day proposed: {fmtDate(r.proposedLastDay)}</p>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}
