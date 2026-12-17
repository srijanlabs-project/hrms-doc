import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, History, Plus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { DateInput } from "@/features/time/time-fields";
import { Async, errMsg, useGet } from "@/features/workplace/shared";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, Screen, Sheet, Textarea, useToast } from "@/ui/kit";

export interface Regularization {
  id: string;
  date: string;
  inTime: string | null;
  outTime: string | null;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  decisionNote: string | null;
  createdAt: string;
}
export const REG_KEY = ["attendance", "regularizations", "mine"];

function NewRequestSheet({ open, onClose, initialDate }: { open: boolean; onClose: () => void; initialDate?: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [date, setDate] = useState(initialDate ?? todayIst());
  const [inTime, setIn] = useState("");
  const [outTime, setOut] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => apiPost("/attendance/regularizations", { date, inTime: inTime || undefined, outTime: outTime || undefined, reason: reason.trim() }),
    onSuccess: () => {
      toast.success("Correction request sent to your approver.");
      void qc.invalidateQueries({ queryKey: REG_KEY });
      setReason("");
      setIn("");
      setOut("");
      onClose();
    },
    onError: (e) => setError(errMsg(e)),
  });
  const valid = !!date && (!!inTime || !!outTime) && reason.trim().length >= 5;

  return (
    <Sheet open={open} onClose={onClose} title="Request attendance correction">
      <p className="text-[13px] text-muted">Forgot to punch in or out? Tell us what your times should be — your manager (or HR) approves it.</p>
      <Field label="Date">
        <DateInput value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="In time"><Input type="time" value={inTime} onChange={(e) => setIn(e.target.value)} /></Field>
        <Field label="Out time"><Input type="time" value={outTime} onChange={(e) => setOut(e.target.value)} /></Field>
      </div>
      <Field label="Reason" hint="At least 5 characters.">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Phone battery died, worked on site all day" />
      </Field>
      {error && <Notice tone="red">{error}</Notice>}
      <Button block loading={create.isPending} disabled={!valid} onClick={() => { setError(null); create.mutate(); }}>Send request</Button>
    </Sheet>
  );
}

const TONE: Record<string, "green" | "amber" | "red" | "gray"> = { Pending: "amber", Approved: "green", Rejected: "red", Cancelled: "gray" };

/** Missed-punch / attendance correction requests (employee side). Approvers act on them in the Approvals tab "Attendance". */
export function RegularizationScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const list = useGet<Regularization[]>(REG_KEY, () => apiGet<Regularization[]>("/attendance/regularizations/my"));
  const cancel = useMutation({
    mutationFn: (id: string) => apiPost(`/attendance/regularizations/${id}/cancel`),
    onSuccess: () => { toast.success("Request cancelled."); void qc.invalidateQueries({ queryKey: REG_KEY }); },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Screen title="Attendance corrections" back right={<Button size="sm" onClick={() => setSheet(true)} className="mr-2"><Plus size={16} /> New</Button>}>
      <Async<Regularization[]>
        query={list}
        isEmpty={(d) => d.length === 0}
        empty={<Card><EmptyState icon={<History size={26} />} title="No correction requests" hint="Missed a punch? Request a correction and your approver will review it." action={<Button onClick={() => setSheet(true)}>Request a correction</Button>} /></Card>}
      >
        {(rows) => (
          <div className="space-y-3">
            {rows.map((r) => (
              <Card key={r.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-semibold">{fmtDate(r.date)}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted"><Clock size={13} /> {r.inTime ?? "—"} to {r.outTime ?? "—"}</p>
                  </div>
                  <Badge tone={TONE[r.status] ?? "gray"}>{r.status}</Badge>
                </div>
                <p className="mt-2 text-[13px] text-ink/80">“{r.reason}”</p>
                {r.decisionNote && <p className="mt-1.5 text-[12px] text-muted">Approver note: {r.decisionNote}</p>}
                {r.status === "Pending" && <Button size="sm" variant="outline" className="mt-3" loading={cancel.isPending && cancel.variables === r.id} onClick={() => cancel.mutate(r.id)}>Cancel request</Button>}
              </Card>
            ))}
          </div>
        )}
      </Async>
      <NewRequestSheet open={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
}
