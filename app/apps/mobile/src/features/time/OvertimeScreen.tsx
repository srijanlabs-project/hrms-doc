import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Timer } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, fmtMoney, todayIst } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, Segmented, Sheet, StatusBadge, Textarea, useToast } from "@/ui/kit";
import { DateInput } from "./time-fields";
import { DecideButtons, DecideSheet, errMsg, fmtHours, KV, QueryError, StatTile, useCaps, ymd, type DecideTarget } from "./time-shared";

type Settlement = "Payable" | "CompOff";
interface Overtime {
  id: string;
  employeeId: string;
  employee: { id: string; legalName: string; employeeCode: string };
  date: string;
  hoursRequested: number;
  reason: string | null;
  settlementType: Settlement;
  compOffDaysCredited: number | null;
  status: string;
  approverId: string | null;
  payableAmount: number | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

type Tab = "mine" | "team";
const SETTLE_LABEL: Record<Settlement, string> = { Payable: "Paid with salary", CompOff: "Comp-off leave" };

export function OvertimeScreen() {
  const { me, isManager } = useCaps();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("mine");
  const [sheet, setSheet] = useState(false);
  const [detail, setDetail] = useState<Overtime | null>(null);
  const [decide, setDecide] = useState<DecideTarget | null>(null);

  const mine = useQuery({ queryKey: ["time", "overtime", "mine"], queryFn: () => apiGet<Overtime[]>("/workforce/overtime/my"), enabled: !!me, refetchOnMount: "always" });
  const team = useQuery({ queryKey: ["time", "overtime", "team"], queryFn: () => apiGet<Overtime[]>("/workforce/overtime/team"), enabled: isManager, refetchOnMount: "always" });

  const items = useMemo(() => [...(mine.data ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [mine.data]);
  const month = todayIst().slice(0, 7);
  const stats = useMemo(() => {
    const sum = (f: (o: Overtime) => boolean) => items.filter(f).reduce((n, o) => n + o.hoursRequested, 0);
    return {
      pending: items.filter((o) => o.status === "Pending").length,
      approvedMonth: sum((o) => o.status === "Approved" && ymd(o.date).startsWith(month)),
      approvedTotal: sum((o) => o.status === "Approved"),
    };
  }, [items, month]);
  const teamItems = team.data ?? [];

  const onDecided = (t: DecideTarget) => {
    toast.success(`${t.decision === "approve" ? "Approved" : "Rejected"} · ${t.requesterName}'s overtime`);
    setDecide(null);
    qc.setQueryData<Overtime[]>(["time", "overtime", "team"], (old) => old?.filter((o) => `/workforce/overtime/${o.id}` !== t.basePath));
    void qc.invalidateQueries({ queryKey: ["time", "overtime"] });
    void qc.invalidateQueries({ queryKey: ["bootstrap"] });
  };

  const tabs = [{ value: "mine" as const, label: "My overtime", badge: stats.pending }, ...(isManager ? [{ value: "team" as const, label: "Team", badge: teamItems.length }] : [])];

  return (
    <Screen title="Overtime" back>
      {isManager && <Segmented<Tab> value={tab} onChange={setTab} options={tabs} />}

      {tab === "mine" && (
        <>
          <Button block onClick={() => setSheet(true)}>
            <Plus size={18} /> Request overtime
          </Button>

          {mine.isLoading ? (
            <LoadingList rows={4} />
          ) : mine.isError ? (
            <QueryError error={mine.error} onRetry={() => void mine.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={<Timer size={26} />} title="No overtime requests" hint="Worked beyond your shift? Request overtime and your manager will approve it — paid with salary or as comp-off leave." />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <StatTile label="Awaiting" value={stats.pending} tone="text-[#8a5a0b]" />
                <StatTile label="This month" value={fmtHours(stats.approvedMonth)} tone="text-brand-700" />
                <StatTile label="All approved" value={fmtHours(stats.approvedTotal)} />
              </div>
              <ListCard>
                {items.map((o) => (
                  <ListRow
                    key={o.id}
                    icon={<Timer size={18} />}
                    title={`${fmtHours(o.hoursRequested)} · ${fmtDate(o.date, { weekday: "short", day: "numeric", month: "short" })}`}
                    subtitle={o.settlementType === "CompOff" ? "Comp-off leave" : "Paid with salary"}
                    meta={<StatusBadge status={o.status} />}
                    onClick={() => setDetail(o)}
                  />
                ))}
              </ListCard>
            </>
          )}
        </>
      )}

      {tab === "team" && isManager && (
        <>
          {team.isLoading ? (
            <LoadingList rows={3} />
          ) : team.isError ? (
            <QueryError error={team.error} onRetry={() => void team.refetch()} />
          ) : teamItems.length === 0 ? (
            <Card>
              <EmptyState icon={<Timer size={26} />} title="Nothing waiting" hint="Overtime requests from your team appear here for approval." />
            </Card>
          ) : (
            teamItems.map((o) => (
              <Card key={o.id} className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <Avatar name={o.employee.legalName} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{o.employee.legalName}</p>
                    <p className="text-[13px] text-muted">
                      {fmtHours(o.hoursRequested)} on {fmtDate(o.date, { weekday: "short", day: "numeric", month: "short" })}
                    </p>
                  </div>
                  <Badge tone={o.settlementType === "CompOff" ? "blue" : "gray"}>{o.settlementType === "CompOff" ? "Comp-off" : "Payable"}</Badge>
                </div>
                {o.reason && <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-[13px] text-ink/80">"{o.reason}"</p>}
                <DecideButtons
                  onApprove={() => setDecide({ basePath: `/workforce/overtime/${o.id}`, requesterName: o.employee.legalName, summary: `Overtime · ${fmtHours(o.hoursRequested)} on ${fmtDate(o.date)}`, decision: "approve" })}
                  onReject={() => setDecide({ basePath: `/workforce/overtime/${o.id}`, requesterName: o.employee.legalName, summary: `Overtime · ${fmtHours(o.hoursRequested)} on ${fmtDate(o.date)}`, decision: "reject" })}
                />
              </Card>
            ))
          )}
        </>
      )}

      <RequestSheet open={sheet} onClose={() => setSheet(false)} />
      <DetailSheet item={detail} onClose={() => setDetail(null)} />
      <DecideSheet target={decide} onClose={() => setDecide(null)} onDone={onDecided} />
    </Screen>
  );
}

function DetailSheet({ item, onClose }: { item: Overtime | null; onClose: () => void }) {
  if (!item) return null;
  return (
    <Sheet open onClose={onClose} title="Overtime request">
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtHours(item.hoursRequested)}</p>
          <StatusBadge status={item.status} />
        </div>
        <p className="text-[13px] text-muted">{fmtDate(item.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </Card>
      {item.status === "Rejected" && item.decisionNote && (
        <Notice tone="red">
          <span className="font-semibold">Reason: </span>
          {item.decisionNote}
        </Notice>
      )}
      {item.status === "Approved" && item.decisionNote && (
        <Notice>
          <span className="font-semibold">Approver note: </span>
          {item.decisionNote}
        </Notice>
      )}
      {item.status === "Pending" && !item.approverId && <Notice tone="amber">You have no reporting manager set, so HR will review this request.</Notice>}
      <div className="divide-y divide-line/70">
        <KV label="Settlement">{SETTLE_LABEL[item.settlementType]}</KV>
        {item.status === "Approved" && item.settlementType === "CompOff" && item.compOffDaysCredited != null && <KV label="Comp-off credited">{item.compOffDaysCredited} {item.compOffDaysCredited === 1 ? "day" : "days"}</KV>}
        {item.status === "Approved" && item.settlementType === "Payable" && item.payableAmount != null && <KV label="Estimated pay">{fmtMoney(item.payableAmount)}</KV>}
        {item.reason && <KV label="Reason">{item.reason}</KV>}
        <KV label="Requested">{fmtDate(item.createdAt)}</KV>
        {item.decidedAt && <KV label="Decided">{fmtDate(item.decidedAt)}</KV>}
      </div>
      {item.status === "Approved" && item.settlementType === "Payable" && <p className="text-[12px] text-muted">Pay is an estimate; the final amount is calculated in payroll.</p>}
    </Sheet>
  );
}

function RequestSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [date, setDate] = useState(todayIst());
  const [hours, setHours] = useState("");
  const [settlement, setSettlement] = useState<Settlement>("Payable");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (input: { date: string; hoursRequested: number; settlementType: Settlement; reason?: string }) => apiPost<Overtime>("/workforce/overtime", input),
    onSuccess: (o) => {
      void qc.invalidateQueries({ queryKey: ["time", "overtime"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success(o.approverId ? "Overtime request sent to your manager" : "Overtime request submitted");
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setDate(todayIst());
    setHours("");
    setSettlement("Payable");
    setReason("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const h = Number(hours);
  const hoursError = !hours.trim() ? "Enter the hours you worked." : !Number.isFinite(h) || h <= 0 ? "Hours must be more than 0." : h > 16 ? "You can request at most 16 hours." : undefined;
  const dateError = !date ? "Choose a date." : undefined;

  const submit = () => {
    setTouched(true);
    if (hoursError || dateError) return;
    create.mutate({ date, hoursRequested: Math.round(h * 100) / 100, settlementType: settlement, ...(reason.trim() ? { reason: reason.trim() } : {}) });
  };

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="Request overtime">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" error={touched ? dateError : undefined}>
          <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Hours" error={touched ? hoursError : undefined}>
          <Input type="number" inputMode="decimal" step="0.25" min="0" max="16" placeholder="e.g. 2.5" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
      </div>

      <div className="space-y-1.5">
        <span className="text-[13px] font-medium text-ink/80">How should it be settled?</span>
        <Segmented<Settlement> value={settlement} onChange={setSettlement} options={[{ value: "Payable", label: "Pay me" }, { value: "CompOff", label: "Comp-off" }]} />
        <p className="text-xs text-muted">{settlement === "Payable" ? "Added to your pay once approved (estimated at 1.5× your hourly rate)." : "Approved hours are credited to your Comp Off leave balance — 8 hours make 1 day."}</p>
      </div>

      <Field label="Reason (optional)" hint={`${reason.length}/300`}>
        <Textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Month-end close, production release" />
      </Field>

      {create.error && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>
        Submit request
      </Button>
    </Sheet>
  );
}
