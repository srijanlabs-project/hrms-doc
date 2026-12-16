import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ClipboardList, Plus, ShieldCheck, X } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, Notice, Sheet, Textarea } from "@/ui/kit";
import { ConfirmBar, ConfirmButton, DateInput, ErrorNotice, ProgressBar, QueryView, retryUnlessForbidden, SelectInput, useAction, useRoster } from "./shared";
import type { Pip } from "./types";

export const PIPS_KEY = ["growth", "pips"];

const STATUS_TONE: Record<Pip["status"], "amber" | "green" | "blue" | "red"> = { Active: "amber", Completed: "green", Extended: "blue", Failed: "red" };

export const useTeamPips = (enabled: boolean) => useQuery({ queryKey: [...PIPS_KEY, "team"], queryFn: () => apiGet<Pip[]>("/performance/pips/team"), enabled, retry: retryUnlessForbidden });
export const useMyPips = () => useQuery({ queryKey: [...PIPS_KEY, "mine"], queryFn: () => apiGet<Pip[]>("/performance/pips/mine"), retry: retryUnlessForbidden });

const doneCount = (p: Pip) => p.objectives.filter((o) => o.status === "Completed").length;
const pct = (p: Pip) => (p.objectives.length ? (doneCount(p) / p.objectives.length) * 100 : 0);

export function PipCard({ pip, showPerson, onOpen }: { pip: Pip; showPerson: boolean; onOpen: () => void }) {
  return (
    <Card onClick={onOpen}>
      <div className="flex items-start gap-3">
        {showPerson && <Avatar name={pip.employee.legalName} size={40} />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{showPerson ? pip.employee.legalName : "Performance improvement plan"}</p>
          <p className="text-[12px] text-muted">
            {fmtDate(pip.startDate, { day: "numeric", month: "short" })} – {fmtDate(pip.endDate)}
          </p>
        </div>
        <Badge tone={STATUS_TONE[pip.status]}>{pip.status}</Badge>
      </div>
      <p className="mt-2.5 line-clamp-2 text-[13px] text-ink/80">{pip.reason}</p>
      <div className="mt-3 space-y-1.5">
        <ProgressBar value={pct(pip)} label="Objectives completed" />
        <p className="text-[12px] text-muted">
          {doneCount(pip)} of {pip.objectives.length} objectives done
        </p>
      </div>
    </Card>
  );
}

/* ------------------------------ detail sheet ------------------------------ */

function PipBody({ pip, readOnly, onClose }: { pip: Pip; readOnly: boolean; onClose: () => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"Completed" | "Extended" | "Failed">("Completed");
  const [notes, setNotes] = useState("");
  const active = pip.status === "Active";

  const complete = useAction((id: string) => apiPost(`/performance/pips/objectives/${id}/complete`), { invalidate: [PIPS_KEY], success: "Objective marked complete", onDone: () => setConfirming(null) });
  const close = useAction((v: { outcome: string; outcomeNotes?: string }) => apiPost(`/performance/pips/${pip.id}/close`, v), { invalidate: [PIPS_KEY], success: "Plan closed", onDone: onClose });

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[pip.status]}>{pip.status}</Badge>
          <Badge tone="gray">
            {fmtDate(pip.startDate, { day: "numeric", month: "short" })} – {fmtDate(pip.endDate)}
          </Badge>
        </div>
        {!readOnly && <h3 className="text-[18px] font-semibold">{pip.employee.legalName}</h3>}
        <p className="text-[14px] leading-relaxed text-ink/85">{pip.reason}</p>
      </div>

      <div className="space-y-2 rounded-2xl bg-white/70 p-4">
        <div className="flex items-end justify-between">
          <span className="text-[13px] font-medium text-ink/75">Objectives</span>
          <span className="text-[13px] font-semibold text-brand-800">
            {doneCount(pip)}/{pip.objectives.length}
          </span>
        </div>
        <ProgressBar value={pct(pip)} height="h-3" label="Objectives completed" />
      </div>

      <div className="space-y-2">
        {pip.objectives.map((o) => {
          const done = o.status === "Completed";
          return (
            <div key={o.id} className="rounded-2xl bg-white/70 p-3">
              <div className="flex items-center gap-3">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${done ? "bg-brand-600 text-white" : "border-2 border-brand-200 text-transparent"}`}>
                  <Check size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-[14px] font-medium leading-snug ${done ? "text-muted line-through" : ""}`}>{o.title}</p>
                  {done && o.completedAt && <p className="text-[12px] text-muted">Done {fmtDate(o.completedAt, { day: "numeric", month: "short" })}</p>}
                </div>
                {!done && active && !readOnly && confirming !== o.id && (
                  <Button size="sm" variant="secondary" onClick={() => setConfirming(o.id)} className="h-11 min-w-[44px]">
                    Mark done
                  </Button>
                )}
              </div>
              {confirming === o.id && (
                <div className="mt-3">
                  <ConfirmBar message="Mark this objective as complete?" confirmLabel="Mark done" pending={complete.isPending} onCancel={() => setConfirming(null)} onConfirm={() => complete.mutate(o.id)} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!active && (
        <Notice tone="green" icon={<ShieldCheck size={16} />}>
          Closed as <b>{pip.status}</b>
          {pip.closedAt ? ` on ${fmtDate(pip.closedAt)}` : ""}.{pip.outcomeNotes ? ` ${pip.outcomeNotes}` : ""}
        </Notice>
      )}

      {active && !readOnly && (
        <div className="space-y-3 rounded-2xl bg-brand-50/80 p-3.5">
          <h4 className="text-[15px] font-semibold">Close this plan</h4>
          <Field label="Outcome">
            <SelectInput value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
              <option value="Completed">Completed — objectives met</option>
              <option value="Extended">Extended — more time needed</option>
              <option value="Failed">Failed — objectives not met</option>
            </SelectInput>
          </Field>
          <Field label="Notes (optional)" hint={`${notes.length}/1000`}>
            <Textarea value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
          </Field>
          <ErrorNotice error={close.error} />
          <ConfirmButton
            label="Close plan"
            message={`Close this plan as ${outcome}? ${pip.employee.legalName.split(" ")[0]} will be notified.`}
            confirmLabel="Close plan"
            danger={outcome === "Failed"}
            pending={close.isPending}
            onConfirm={() => close.mutate({ outcome, ...(notes.trim() ? { outcomeNotes: notes.trim() } : {}) })}
          />
        </div>
      )}
    </>
  );
}

export function PipSheet({ pip, readOnly, onClose }: { pip: Pip | null; readOnly: boolean; onClose: () => void }) {
  return (
    <Sheet open={!!pip} onClose={onClose} title="Improvement plan">
      {pip && <PipBody key={pip.id + pip.status} pip={pip} readOnly={readOnly} onClose={onClose} />}
    </Sheet>
  );
}

/* ------------------------------ create sheet ------------------------------ */

function CreatePipSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const roster = useRoster(open);
  const [employeeId, setEmployeeId] = useState("");
  const [reason, setReason] = useState("");
  const [start, setStart] = useState(todayIst());
  const [end, setEnd] = useState("");
  const [objectives, setObjectives] = useState<string[]>([""]);
  const [touched, setTouched] = useState(false);

  const create = useAction((v: Record<string, unknown>) => apiPost("/performance/pips", v), { invalidate: [PIPS_KEY], success: "Plan created — the employee has been notified", inline: true, onDone: onClose });

  useEffect(() => {
    if (!open) return;
    setEmployeeId("");
    setReason("");
    setStart(todayIst());
    setEnd("");
    setObjectives([""]);
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cleaned = objectives.map((o) => o.trim()).filter(Boolean);
  const errs = {
    employee: employeeId ? undefined : "Choose who this plan is for.",
    reason: reason.trim() ? undefined : "Explain the reason for the plan.",
    end: !end ? "Choose an end date." : end <= start ? "End date must be after the start date." : undefined,
    objectives: cleaned.length === 0 ? "Add at least one objective." : undefined,
  };
  const invalid = Object.values(errs).some(Boolean);

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="New improvement plan">
      <Field label="Team member" error={touched ? errs.employee : undefined}>
        <SelectInput value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">{roster.isLoading ? "Loading…" : "Select a person"}</option>
          {(roster.data ?? []).map((r) => (
            <option key={r.id} value={r.id}>
              {r.legalName} · {r.employeeCode}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Reason" error={touched ? errs.reason : undefined} hint={`${reason.length}/1000`}>
        <Textarea value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} placeholder="What needs to improve, and why?" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start">
          <DateInput value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="End" error={touched ? errs.end : undefined}>
          <DateInput value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>

      <div className="space-y-2">
        <span className="text-[13px] font-medium text-ink/80">Objectives</span>
        {objectives.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={o} maxLength={200} aria-label={`Objective ${i + 1}`} onChange={(e) => setObjectives((s) => s.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Objective ${i + 1}`} />
            {objectives.length > 1 && (
              <button aria-label={`Remove objective ${i + 1}`} onClick={() => setObjectives((s) => s.filter((_, j) => j !== i))} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100/70 text-brand-800">
                <X size={18} />
              </button>
            )}
          </div>
        ))}
        {touched && errs.objectives && <p className="text-xs text-red-600">{errs.objectives}</p>}
        {objectives.length < 20 && (
          <Button variant="secondary" size="sm" className="h-11" onClick={() => setObjectives((s) => [...s, ""])}>
            <Plus size={16} /> Add objective
          </Button>
        )}
      </div>

      <ErrorNotice error={create.error} />
      <Button
        block
        loading={create.isPending}
        onClick={() => {
          setTouched(true);
          if (invalid) return;
          create.mutate({ employeeId, reason: reason.trim(), startDate: start, endDate: end, objectives: cleaned });
        }}
      >
        Create plan
      </Button>
    </Sheet>
  );
}

/* --------------------------------- panel --------------------------------- */

export function PipPanel() {
  const q = useTeamPips(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <QueryView q={q} rows={2} rowClass="h-36" forbiddenHint="Improvement plans are managed by managers and HR.">
      {(list) => (
        <>
          <Button block onClick={() => setCreating(true)}>
            <Plus size={20} />
            New improvement plan
          </Button>
          {list.length === 0 ? (
            <Card>
              <EmptyState icon={<ClipboardList size={26} />} title="No improvement plans" hint="Plans you create for your direct reports appear here, with objective tracking." />
            </Card>
          ) : (
            [...list]
              .sort((a, b) => Number(a.status !== "Active") - Number(b.status !== "Active"))
              .map((p) => <PipCard key={p.id} pip={p} showPerson onOpen={() => setOpenId(p.id)} />)
          )}
          <PipSheet pip={list.find((p) => p.id === openId) ?? null} readOnly={false} onClose={() => setOpenId(null)} />
          <CreatePipSheet open={creating} onClose={() => setCreating(false)} />
        </>
      )}
    </QueryView>
  );
}
