import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ListChecks, Plus } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Avatar, Badge, Button, Field, Input, Notice, Sheet, Skeleton, Textarea } from "@/ui/kit";
import { ConfirmButton, cx, DateInput, daysFromToday, ErrorNotice, retryUnlessForbidden, SelectInput, StatusPill, useAction, useRoster } from "./shared";
import type { AgendaItem, CheckIn } from "./types";

export const CHECKINS_KEY = ["growth", "checkins"];

export function whenLabel(iso: string): string {
  const d = daysFromToday(iso);
  if (d === null) return "";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
}

/* ------------------------------- schedule -------------------------------- */

export function ScheduleSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const roster = useRoster(open);
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState("");
  const [agenda, setAgenda] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useAction((v: Record<string, unknown>) => apiPost("/performance/check-ins", v), { invalidate: [CHECKINS_KEY], success: "1:1 scheduled", inline: true, onDone: onClose });

  useEffect(() => {
    if (!open) return;
    setEmployeeId("");
    setDate("");
    setAgenda("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A one-person team needs no choice.
  useEffect(() => {
    if (open && roster.data?.length === 1) setEmployeeId(roster.data[0]!.id);
  }, [open, roster.data]);

  const errs = { employee: employeeId ? undefined : "Choose who the 1:1 is with.", date: date ? undefined : "Pick a date." };

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="Schedule a 1:1">
      <Field label="With" error={touched ? errs.employee : undefined}>
        <SelectInput value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">{roster.isLoading ? "Loading…" : "Select a team member"}</option>
          {(roster.data ?? []).map((r) => (
            <option key={r.id} value={r.id}>
              {r.legalName}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Date" error={touched ? errs.date : undefined}>
        <DateInput value={date} min={todayIst()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Agenda (optional)" hint={`${agenda.length}/1000 · you can add discussion points later too`}>
        <Textarea value={agenda} maxLength={1000} onChange={(e) => setAgenda(e.target.value)} placeholder="What would you like to cover?" />
      </Field>
      {roster.isError && <Notice tone="red">Couldn't load your team. Close and try again.</Notice>}
      <ErrorNotice error={create.error} />
      <Button
        block
        loading={create.isPending}
        onClick={() => {
          setTouched(true);
          if (errs.employee || errs.date) return;
          create.mutate({ employeeId, scheduledDate: date, ...(agenda.trim() ? { agenda: agenda.trim() } : {}) });
        }}
      >
        Schedule 1:1
      </Button>
    </Sheet>
  );
}

/* --------------------------------- detail -------------------------------- */

function Agenda({ ci, myEmployeeId, editable }: { ci: CheckIn; myEmployeeId: string; editable: boolean }) {
  const [topic, setTopic] = useState("");
  const q = useQuery({ queryKey: [...CHECKINS_KEY, "agenda", ci.id], queryFn: () => apiGet<AgendaItem[]>(`/performance/check-ins/${ci.id}/agenda-items`), retry: retryUnlessForbidden });
  const add = useAction((t: string) => apiPost(`/performance/check-ins/${ci.id}/agenda-items`, { topic: t }), { invalidate: [[...CHECKINS_KEY, "agenda", ci.id]], success: "Added to agenda", onDone: () => setTopic("") });
  const done = useAction((id: string) => apiPost(`/performance/check-ins/agenda-items/${id}/discussed`), { invalidate: [[...CHECKINS_KEY, "agenda", ci.id]] });

  const items = q.data ?? [];
  const discussed = items.filter((i) => i.isDiscussed).length;
  const firstName = (p: { legalName: string }) => p.legalName.split(" ")[0];
  const adderName = (id: string) => (id === myEmployeeId ? "You" : id === ci.managerId ? firstName(ci.manager) : firstName(ci.employee));

  const submit = () => {
    const t = topic.trim();
    if (t) add.mutate(t);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h4 className="text-[15px] font-semibold">Agenda</h4>
        {items.length > 0 && (
          <span className="text-xs text-muted">
            {discussed}/{items.length} discussed
          </span>
        )}
      </div>

      {q.isLoading ? (
        <Skeleton className="h-14" />
      ) : q.isError ? (
        <Notice tone="red">
          Couldn't load the agenda.{" "}
          <button className="font-semibold underline" onClick={() => q.refetch()}>
            Retry
          </button>
        </Notice>
      ) : items.length === 0 ? (
        <p className="rounded-2xl bg-white/60 px-3.5 py-3 text-[13px] text-muted">No discussion points yet. Add what you'd like to talk about — both of you can contribute.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-3 rounded-2xl bg-white/70 py-1.5 pl-2 pr-4">
              <button
                aria-label={it.isDiscussed ? "Discussed" : `Mark "${it.topic}" as discussed`}
                aria-pressed={it.isDiscussed}
                disabled={it.isDiscussed || ci.status === "Cancelled" || done.isPending}
                onClick={() => done.mutate(it.id)}
                className="grid h-11 w-11 shrink-0 place-items-center"
              >
                <span className={cx("grid h-7 w-7 place-items-center rounded-full transition", it.isDiscussed ? "bg-brand-600 text-white" : "border-2 border-brand-300 text-transparent")}>
                  <Check size={15} />
                </span>
              </button>
              <div className="min-w-0 flex-1 py-1.5">
                <p className={cx("text-[14px] leading-snug", it.isDiscussed && "text-muted line-through")}>{it.topic}</p>
                <p className="text-[11px] text-muted">Added by {adderName(it.addedByEmployeeId)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input value={topic} maxLength={200} aria-label="New agenda item" onChange={(e) => setTopic(e.target.value)} placeholder="Add a discussion point" />
          <Button type="submit" loading={add.isPending} disabled={!topic.trim()} aria-label="Add agenda item" className="w-12 shrink-0 px-0">
            <Plus size={20} />
          </Button>
        </form>
      )}
    </div>
  );
}

function Notes({ ci, iAmManager, canEdit }: { ci: CheckIn; iAmManager: boolean; canEdit: boolean }) {
  const mine = (iAmManager ? ci.managerNotes : ci.employeeNotes) ?? "";
  const theirs = (iAmManager ? ci.employeeNotes : ci.managerNotes) ?? "";
  const [text, setText] = useState(mine);
  useEffect(() => setText(mine), [mine]);

  const save = useAction((notes: string) => apiPost(`/performance/check-ins/${ci.id}/${iAmManager ? "manager" : "employee"}-notes`, { notes }), { invalidate: [CHECKINS_KEY], success: "Notes saved" });
  const counterpart = iAmManager ? ci.employee.legalName.split(" ")[0] : ci.manager.legalName.split(" ")[0];

  return (
    <div className="space-y-2.5">
      <h4 className="px-1 text-[15px] font-semibold">Notes</h4>
      {canEdit ? (
        <div className="space-y-2">
          <Field label="Your notes" hint={`${text.length}/2000 · visible to both of you`}>
            <Textarea value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} className="min-h-28" placeholder="Capture decisions, actions and takeaways" />
          </Field>
          <Button block variant="secondary" loading={save.isPending} disabled={!text.trim() || text.trim() === mine.trim()} onClick={() => save.mutate(text.trim())}>
            Save notes
          </Button>
        </div>
      ) : mine ? (
        <div className="rounded-2xl bg-white/70 p-3.5">
          <p className="mb-1 text-[12px] font-medium text-muted">Your notes</p>
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{mine}</p>
        </div>
      ) : null}
      {theirs && (
        <div className="rounded-2xl bg-brand-50/90 p-3.5">
          <p className="mb-1 text-[12px] font-medium text-muted">{counterpart}'s notes</p>
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{theirs}</p>
        </div>
      )}
    </div>
  );
}

function Body({ ci, myEmployeeId, onClose }: { ci: CheckIn; myEmployeeId: string; onClose: () => void }) {
  const iAmManager = ci.managerId === myEmployeeId;
  const other = iAmManager ? ci.employee : ci.manager;
  const scheduled = ci.status === "Scheduled";
  const overdue = scheduled && (daysFromToday(ci.scheduledDate) ?? 0) < 0;

  const complete = useAction(() => apiPost(`/performance/check-ins/${ci.id}/complete`), { invalidate: [CHECKINS_KEY], success: "1:1 marked as completed", onDone: onClose });
  const cancel = useAction(() => apiPost(`/performance/check-ins/${ci.id}/cancel`), { invalidate: [CHECKINS_KEY], success: "1:1 cancelled", onDone: onClose });

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={other.legalName} size={52} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[18px] font-semibold leading-tight">1:1 with {other.legalName}</h3>
          <p className="text-[13px] text-muted">{fmtDate(ci.scheduledDate, { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={ci.status} />
        <Badge tone={overdue ? "amber" : "gray"}>{whenLabel(ci.scheduledDate)}</Badge>
        {overdue && iAmManager && <Badge tone="amber">Needs wrap-up</Badge>}
      </div>

      {ci.agenda && (
        <div className="rounded-2xl bg-white/70 p-3.5">
          <p className="mb-1 text-[12px] font-medium text-muted">Agenda note</p>
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{ci.agenda}</p>
        </div>
      )}

      <Agenda ci={ci} myEmployeeId={myEmployeeId} editable={scheduled} />
      <Notes ci={ci} iAmManager={iAmManager} canEdit={ci.status !== "Cancelled"} />

      {iAmManager && scheduled && (
        <div className="space-y-3 pt-1">
          <ConfirmButton variant="primary" label="Mark as completed" message="Mark this 1:1 as completed? You can still edit notes afterwards." confirmLabel="Complete" pending={complete.isPending} onConfirm={() => complete.mutate(undefined)} />
          <ConfirmButton label="Cancel this 1:1" message={`Cancel the 1:1 with ${other.legalName.split(" ")[0]}?`} confirmLabel="Cancel 1:1" danger pending={cancel.isPending} onConfirm={() => cancel.mutate(undefined)} />
        </div>
      )}
      {!iAmManager && scheduled && (
        <p className="flex items-center gap-2 px-1 text-[12px] text-muted">
          <ListChecks size={14} /> {ci.manager.legalName.split(" ")[0]} will mark this 1:1 completed after you meet.
        </p>
      )}
    </>
  );
}

export function CheckInSheet({ checkIn, myEmployeeId, onClose }: { checkIn: CheckIn | null; myEmployeeId: string; onClose: () => void }) {
  return (
    <Sheet open={!!checkIn} onClose={onClose} title="1:1 check-in">
      {checkIn && <Body key={checkIn.id} ci={checkIn} myEmployeeId={myEmployeeId} onClose={onClose} />}
    </Sheet>
  );
}
