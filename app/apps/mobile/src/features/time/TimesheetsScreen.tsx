import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, Plus, Undo2 } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Avatar, Button, Card, EmptyState, Field, Input, ListCard, ListRow, LoadingList, Notice, Screen, Segmented, SectionTitle, Sheet, StatusBadge, useToast } from "@/ui/kit";
import { DateInput } from "./time-fields";
import { addDays, DecideButtons, DecideSheet, errMsg, fmtDayLong, fmtDayMonth, fmtFull, fmtHours, KV, mondayOf, QueryError, useCaps, weekdayMon0, ymd, type DecideTarget } from "./time-shared";

interface Entry {
  id: string;
  employeeId: string;
  employee: { id: string; legalName: string; employeeCode: string };
  date: string;
  hours: number;
  activity: string;
  /** Draft only ever appears after a withdraw — create() submits straight away. */
  status: "Draft" | "Submitted" | "Approved" | "Rejected" | string;
  approverId: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

type Tab = "mine" | "team";
const DOW = ["M", "T", "W", "T", "F", "S", "S"];
/** The API's "Draft" is what a withdrawn entry goes back to; call it what the user did. */
const statusLabel = (s: string) => (s === "Draft" ? "Withdrawn" : s);
const counts = (e: Entry) => e.status === "Submitted" || e.status === "Approved";

export function TimesheetsScreen() {
  const { me, isManager } = useCaps();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("mine");
  const [logOpen, setLogOpen] = useState(false);
  const [detail, setDetail] = useState<Entry | null>(null);
  const [decide, setDecide] = useState<DecideTarget | null>(null);

  const mine = useQuery({ queryKey: ["time", "timesheets", "mine"], queryFn: () => apiGet<Entry[]>("/workforce/timesheets/my"), enabled: !!me, refetchOnMount: "always" });
  const team = useQuery({ queryKey: ["time", "timesheets", "team"], queryFn: () => apiGet<Entry[]>("/workforce/timesheets/team"), enabled: isManager, refetchOnMount: "always" });

  const items = useMemo(() => [...(mine.data ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [mine.data]);
  const today = todayIst();
  const monday = mondayOf(today);

  // Hours per weekday this week (submitted + approved only).
  const week = useMemo(() => {
    const perDay = Array(7).fill(0) as number[];
    for (const e of items) {
      const d = ymd(e.date);
      if (counts(e) && d >= monday && d <= addDays(monday, 6)) perDay[weekdayMon0(d)]! += e.hours;
    }
    return { perDay, total: perDay.reduce((a, b) => a + b, 0) };
  }, [items, monday]);

  // Group by week (Monday start), newest first.
  const groups = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of items) {
      const k = mondayOf(ymd(e.date));
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [items]);

  const teamAll = team.data ?? [];
  const teamPending = useMemo(() => teamAll.filter((e) => e.status === "Submitted").sort((a, b) => a.employee.legalName.localeCompare(b.employee.legalName) || b.date.localeCompare(a.date)), [teamAll]);
  const teamDecided = useMemo(() => teamAll.filter((e) => e.status === "Approved" || e.status === "Rejected").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "")).slice(0, 10), [teamAll]);
  const pendingMine = items.filter((e) => e.status === "Submitted").length;

  const onDecided = (t: DecideTarget) => {
    toast.success(`${t.decision === "approve" ? "Approved" : "Rejected"} · ${t.requesterName}'s timesheet`);
    setDecide(null);
    void qc.invalidateQueries({ queryKey: ["time", "timesheets"] });
    void qc.invalidateQueries({ queryKey: ["bootstrap"] });
  };

  const tabs = [{ value: "mine" as const, label: "My timesheets", badge: pendingMine }, ...(isManager ? [{ value: "team" as const, label: "Team", badge: teamPending.length }] : [])];

  return (
    <Screen title="Timesheets" back>
      {isManager && <Segmented<Tab> value={tab} onChange={setTab} options={tabs} />}

      {tab === "mine" && (
        <>
          <Button block onClick={() => setLogOpen(true)}>
            <Plus size={18} /> Log time
          </Button>

          {mine.isLoading ? (
            <LoadingList rows={5} />
          ) : mine.isError ? (
            <QueryError error={mine.error} onRetry={() => void mine.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={<ClipboardCheck size={26} />} title="No time logged yet" hint="Log the hours you spend on each activity. Your manager reviews every entry you submit." />
          ) : (
            <>
              <WeekCard perDay={week.perDay} total={week.total} today={today} monday={monday} />
              {groups.map(([start, list]) => {
                const total = list.filter(counts).reduce((n, e) => n + e.hours, 0);
                const title = start === monday ? "This week" : start === addDays(monday, -7) ? "Last week" : `Week of ${fmtDayMonth(start)}`;
                return (
                  <section key={start} className="space-y-2">
                    <SectionTitle action={<span className="text-[13px] font-medium tabular-nums text-muted">{fmtHours(total)}</span>}>{title}</SectionTitle>
                    <ListCard>
                      {list.map((e) => (
                        <ListRow
                          key={e.id}
                          icon={<ClipboardCheck size={18} />}
                          title={e.activity}
                          subtitle={`${fmtDayLong(ymd(e.date))} · ${fmtHours(e.hours)}`}
                          meta={<StatusBadge status={statusLabel(e.status)} />}
                          onClick={() => setDetail(e)}
                        />
                      ))}
                    </ListCard>
                  </section>
                );
              })}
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
          ) : (
            <>
              <SectionTitle>Waiting for you</SectionTitle>
              {teamPending.length === 0 ? (
                <Card>
                  <EmptyState icon={<ClipboardCheck size={26} />} title="You're all caught up" hint="Time your team submits appears here for approval." />
                </Card>
              ) : (
                teamPending.map((e) => {
                  const summary = `${e.activity} · ${fmtHours(e.hours)} on ${fmtDate(e.date)}`;
                  const t = (decision: "approve" | "reject"): DecideTarget => ({ basePath: `/workforce/timesheets/${e.id}`, requesterName: e.employee.legalName, summary, decision });
                  return (
                    <Card key={e.id} className="space-y-2.5">
                      <div className="flex items-start gap-3">
                        <Avatar name={e.employee.legalName} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold">{e.employee.legalName}</p>
                          <p className="text-[13px] text-muted">{fmtDayLong(ymd(e.date))}</p>
                        </div>
                        <span className="text-[16px] font-bold tabular-nums">{fmtHours(e.hours)}</span>
                      </div>
                      <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-[13px] text-ink/80">{e.activity}</p>
                      <DecideButtons onApprove={() => setDecide(t("approve"))} onReject={() => setDecide(t("reject"))} />
                    </Card>
                  );
                })
              )}
              {teamDecided.length > 0 && (
                <>
                  <SectionTitle>Recently decided</SectionTitle>
                  <ListCard>
                    {teamDecided.map((e) => (
                      <ListRow key={e.id} title={`${e.employee.legalName} · ${fmtHours(e.hours)}`} subtitle={`${e.activity} · ${fmtDayMonth(ymd(e.date))}`} meta={<StatusBadge status={e.status} />} />
                    ))}
                  </ListCard>
                </>
              )}
            </>
          )}
        </>
      )}

      <LogSheet open={logOpen} onClose={() => setLogOpen(false)} entries={items} />
      <DetailSheet entry={detail} onClose={() => setDetail(null)} />
      <DecideSheet target={decide} onClose={() => setDecide(null)} onDone={onDecided} />
    </Screen>
  );
}

function WeekCard({ perDay, total, today, monday }: { perDay: number[]; total: number; today: string; monday: string }) {
  const max = Math.max(8, ...perDay);
  return (
    <Card>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[12px] font-medium text-muted">This week</p>
          <p className="text-[26px] font-bold leading-tight tabular-nums">{fmtHours(total)}</p>
        </div>
        <p className="text-[12px] text-muted">{fmtDayMonth(monday)} – {fmtDayMonth(addDays(monday, 6))}</p>
      </div>
      <div className="mt-3 flex h-20 items-end gap-2" aria-label="Hours logged per day this week">
        {perDay.map((h, i) => {
          const isToday = addDays(monday, i) === today;
          return (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-14 w-full items-end">
                <div className={`w-full rounded-lg ${isToday ? "bg-brand-600" : "bg-brand-300"} ${h === 0 ? "opacity-30" : ""}`} style={{ height: `${Math.max(6, (h / max) * 100)}%` }} title={fmtHours(h)} />
              </div>
              <span className={`text-[11px] font-semibold ${isToday ? "text-brand-800" : "text-muted"}`}>{DOW[i]}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function DetailSheet({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);

  const withdraw = useMutation({
    mutationFn: (id: string) => apiPost(`/workforce/timesheets/${id}/withdraw`),
    onSuccess: () => {
      toast.success("Entry withdrawn");
      setConfirm(false);
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["time", "timesheets"] }),
  });

  const resubmit = useMutation({
    mutationFn: (id: string) => apiPost(`/workforce/timesheets/${id}/resubmit`),
    onSuccess: () => {
      toast.success("Entry sent for approval again");
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["time", "timesheets"] }),
  });

  useEffect(() => {
    setConfirm(false);
    withdraw.reset();
    resubmit.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.id]);

  if (!entry) return null;
  return (
    <Sheet open onClose={() => !withdraw.isPending && onClose()} title="Timesheet entry">
      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[26px] font-bold tabular-nums">{fmtHours(entry.hours)}</p>
          <StatusBadge status={statusLabel(entry.status)} />
        </div>
        <p className="text-[13px] text-muted">{fmtFull(ymd(entry.date))}</p>
      </Card>
      {entry.status === "Rejected" && entry.decisionNote && (
        <Notice tone="red">
          <span className="font-semibold">Reason: </span>
          {entry.decisionNote}
        </Notice>
      )}
      {entry.status === "Approved" && entry.decisionNote && (
        <Notice>
          <span className="font-semibold">Approver note: </span>
          {entry.decisionNote}
        </Notice>
      )}
      {entry.status === "Draft" && <Notice tone="amber">You withdrew this entry, so your manager won't see it. Send it again when it's ready for approval.</Notice>}
      {entry.status === "Submitted" && !entry.approverId && <Notice tone="amber">You have no reporting manager set, so HR will review this entry.</Notice>}
      <div className="divide-y divide-line/70">
        <KV label="Activity">{entry.activity}</KV>
        <KV label="Logged">{fmtDate(entry.createdAt)}</KV>
        {entry.decidedAt && <KV label="Decided">{fmtDate(entry.decidedAt)}</KV>}
      </div>
      {entry.status === "Draft" && (
        <Button block loading={resubmit.isPending} onClick={() => resubmit.mutate(entry.id)}>
          Resubmit for approval
        </Button>
      )}
      {entry.status === "Submitted" &&
        (confirm ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={withdraw.isPending}>
              Keep entry
            </Button>
            <Button variant="danger" loading={withdraw.isPending} onClick={() => withdraw.mutate(entry.id)}>
              Yes, withdraw
            </Button>
          </div>
        ) : (
          <Button block variant="secondary" onClick={() => setConfirm(true)}>
            <Undo2 size={16} /> Withdraw entry
          </Button>
        ))}
    </Sheet>
  );
}

function LogSheet({ open, onClose, entries }: { open: boolean; onClose: () => void; entries: Entry[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [date, setDate] = useState(todayIst());
  const [hours, setHours] = useState("");
  const [activity, setActivity] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: (input: { date: string; hours: number; activity: string }) => apiPost<Entry>("/workforce/timesheets", input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["time", "timesheets"] });
      void qc.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success("Time submitted for approval");
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    setDate(todayIst());
    setHours("");
    setActivity("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const recent = useMemo(() => {
    const seen: string[] = [];
    for (const e of entries) if (!seen.includes(e.activity)) seen.push(e.activity);
    return seen.slice(0, 4);
  }, [entries]);

  const h = Number(hours);
  const already = entries.filter((e) => ymd(e.date) === date && counts(e)).reduce((n, e) => n + e.hours, 0);
  const hoursError = !hours.trim() ? "Enter the hours." : !Number.isFinite(h) || h <= 0 ? "Hours must be more than 0." : h > 24 ? "A day has only 24 hours." : already + h > 24 ? `You've already logged ${fmtHours(already)} that day.` : undefined;
  const activityError = !activity.trim() ? "Say what you worked on." : activity.trim().length > 120 ? "Keep it under 120 characters." : undefined;
  const dateError = !date ? "Choose a date." : undefined;

  const submit = () => {
    setTouched(true);
    if (hoursError || activityError || dateError) return;
    create.mutate({ date, hours: Math.round(h * 100) / 100, activity: activity.trim() });
  };

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="Log time">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" error={touched ? dateError : undefined}>
          <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Hours" error={touched ? hoursError : undefined}>
          <Input type="number" inputMode="decimal" step="0.25" min="0" max="24" placeholder="e.g. 7.5" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
      </div>
      {date && already > 0 && !touched && <p className="-mt-2 text-xs text-muted">Already logged that day: {fmtHours(already)}</p>}

      <Field label="Activity" error={touched ? activityError : undefined} hint={`${activity.length}/120`}>
        <Input value={activity} maxLength={120} onChange={(e) => setActivity(e.target.value)} placeholder="e.g. Payroll reconciliation" />
      </Field>
      {recent.length > 0 && (
        <div className="-mt-2 flex flex-wrap gap-2" aria-label="Recent activities">
          {recent.map((r) => (
            <button key={r} onClick={() => setActivity(r)} className="min-h-11 max-w-full truncate rounded-full bg-brand-100/80 px-3.5 text-[13px] font-medium text-brand-800 active:bg-brand-200">
              {r}
            </button>
          ))}
        </div>
      )}

      <Notice>Each entry goes to your manager for approval as soon as you submit it. You can withdraw it until it's decided.</Notice>
      {create.error && <Notice tone="red">{errMsg(create.error)}</Notice>}
      <Button block loading={create.isPending} onClick={submit}>
        Submit for approval
      </Button>
    </Sheet>
  );
}
