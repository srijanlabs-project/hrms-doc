import { useEffect, useState } from "react";
import { CheckCircle2, Flag, Plus } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate, todayIst } from "@/lib/format";
import { Badge, Button, Field, Input, Notice, Sheet, StatusBadge, Textarea } from "@/ui/kit";
import { ConfirmButton, daysFromToday, ErrorNotice, ProgressBar, useAction, DateInput } from "./shared";
import type { Goal, KeyResult } from "./types";

const GOALS_KEY = ["growth", "goals"];

export const goalTone = (g: Goal): "brand" | "amber" | "red" | "gray" => {
  if (g.status !== "Active") return "brand";
  const d = daysFromToday(g.dueDate);
  if (d !== null && d < 0 && g.progress < 100) return "red";
  if (d !== null && d <= 14 && g.progress < 50) return "amber";
  return "brand";
};

export function dueLabel(g: Goal): { text: string; tone: "gray" | "amber" | "red" } | null {
  if (!g.dueDate) return null;
  const d = daysFromToday(g.dueDate);
  const date = fmtDate(g.dueDate, { day: "numeric", month: "short" });
  if (g.status !== "Active" || d === null) return { text: `Due ${date}`, tone: "gray" };
  if (d < 0) return { text: `Overdue · ${date}`, tone: "red" };
  if (d === 0) return { text: "Due today", tone: "amber" };
  if (d <= 14) return { text: `Due in ${d}d · ${date}`, tone: "amber" };
  return { text: `Due ${date}`, tone: "gray" };
}

/* ----------------------------- create goal ---------------------------- */

export function CreateGoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const year = Number(todayIst().slice(0, 4));
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [weight, setWeight] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [touched, setTouched] = useState(false);

  const create = useAction(
    (input: Record<string, unknown>) => apiPost("/performance/goals", input),
    { invalidate: [GOALS_KEY], success: "Goal created", inline: true, onDone: onClose },
  );

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setDescription("");
    setWeight("");
    setDueDate("");
    setTouched(false);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const w = weight.trim() === "" ? null : Number(weight);
  const titleErr = title.trim().length < 2 ? "Give your goal a short title (2+ characters)." : undefined;
  const weightErr = w !== null && (!Number.isInteger(w) || w < 1 || w > 100) ? "Weight must be a whole number from 1 to 100." : undefined;

  const submit = () => {
    setTouched(true);
    if (titleErr || weightErr) return;
    create.mutate({
      periodYear: year,
      title: title.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(w !== null ? { weight: w } : {}),
      ...(dueDate ? { dueDate } : {}),
    });
  };

  return (
    <Sheet open={open} onClose={() => !create.isPending && onClose()} title="New goal">
      <Field label="Goal" error={touched ? titleErr : undefined} hint={`${title.length}/120`}>
        <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Launch the onboarding revamp" autoFocus />
      </Field>
      <Field label="Why it matters (optional)" hint={`${description.length}/1000`}>
        <Textarea value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what success looks like" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Weight %" error={touched ? weightErr : undefined} hint="Optional, 1–100">
          <Input inputMode="numeric" value={weight} onChange={(e) => setWeight(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="e.g. 25" />
        </Field>
        <Field label="Due date" hint="Optional">
          <DateInput value={dueDate} min={todayIst()} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-muted">For the {year} cycle. You can add measurable key results after creating the goal.</p>
      <ErrorNotice error={create.error} />
      <Button block loading={create.isPending} onClick={submit}>
        Create goal
      </Button>
    </Sheet>
  );
}

/* ----------------------------- goal detail ---------------------------- */

function KeyResultRow({ kr, editable }: { kr: KeyResult; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(String(kr.currentValue));
  const pct = kr.targetValue > 0 ? Math.min(100, (kr.currentValue / kr.targetValue) * 100) : 0;
  const done = pct >= 100;

  useEffect(() => setVal(String(kr.currentValue)), [kr.currentValue]);

  const save = useAction((v: number) => apiPost(`/performance/key-results/${kr.id}/value`, { currentValue: v }), {
    invalidate: [GOALS_KEY],
    success: "Key result updated",
    onDone: () => setEditing(false),
  });
  const n = val.trim() === "" ? NaN : Number(val);
  const invalid = !Number.isFinite(n) || n < 0;

  return (
    <div className="space-y-2 rounded-2xl bg-white/70 p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{kr.title}</p>
        {done ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-brand-600" /> : <span className="shrink-0 text-[13px] font-semibold text-brand-800">{Math.round(pct)}%</span>}
      </div>
      <ProgressBar value={pct} height="h-2" label={kr.title} />
      <div className="flex items-center justify-between text-[12px] text-muted">
        <span>
          {kr.currentValue} of {kr.targetValue}
          {kr.unit ? ` ${kr.unit}` : ""}
        </span>
        {editable && !editing && (
          <button onClick={() => setEditing(true)} className="-my-2 -mr-2 grid h-11 place-items-center px-3 text-[13px] font-semibold text-brand-700 underline underline-offset-4">
            Update
          </button>
        )}
      </div>
      {editing && (
        <div className="flex items-center gap-2">
          <Input inputMode="decimal" aria-label={`Current value for ${kr.title}`} value={val} onChange={(e) => setVal(e.target.value.replace(/[^0-9.]/g, ""))} className="flex-1" />
          <Button loading={save.isPending} disabled={invalid} onClick={() => save.mutate(n)}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}

function AddKeyResult({ goalId }: { goalId: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [touched, setTouched] = useState(false);

  const add = useAction(
    (input: Record<string, unknown>) => apiPost("/performance/key-results", input),
    {
      invalidate: [GOALS_KEY],
      success: "Key result added",
      inline: true,
      onDone: () => {
        setOpen(false);
        setTitle("");
        setTarget("");
        setUnit("");
        setTouched(false);
      },
    },
  );
  const t = Number(target);
  const titleErr = title.trim().length < 2 ? "Describe the result (2+ characters)." : undefined;
  const targetErr = !(t > 0) ? "Enter a target above zero." : undefined;

  if (!open) {
    return (
      <Button block variant="secondary" onClick={() => setOpen(true)}>
        <Plus size={18} />
        Add key result
      </Button>
    );
  }
  return (
    <div className="space-y-3 rounded-2xl bg-brand-50/80 p-3.5">
      <Field label="Key result" error={touched ? titleErr : undefined}>
        <Input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Reach 200 sign-ups" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Target" error={touched ? targetErr : undefined}>
          <Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="200" />
        </Field>
        <Field label="Unit (optional)">
          <Input value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} placeholder="users" />
        </Field>
      </div>
      <ErrorNotice error={add.error} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => setOpen(false)} disabled={add.isPending}>
          Cancel
        </Button>
        <Button
          loading={add.isPending}
          onClick={() => {
            setTouched(true);
            if (titleErr || targetErr) return;
            add.mutate({ goalId, title: title.trim(), targetValue: t, ...(unit.trim() ? { unit: unit.trim() } : {}) });
          }}
        >
          Add
        </Button>
      </div>
    </div>
  );
}

function GoalBody({ goal, readOnly, owner, onClose }: { goal: Goal; readOnly: boolean; owner?: string; onClose: () => void }) {
  const [progress, setProgress] = useState(goal.progress);
  const [note, setNote] = useState("");
  const active = goal.status === "Active";
  const hasKrs = goal.keyResults.length > 0;
  const due = dueLabel(goal);

  useEffect(() => setProgress(goal.progress), [goal.progress]);

  const save = useAction((v: { progress: number; note?: string }) => apiPost(`/performance/goals/${goal.id}/progress`, v), {
    invalidate: [GOALS_KEY],
    success: "Progress saved",
    onDone: () => setNote(""),
  });
  const complete = useAction(() => apiPost(`/performance/goals/${goal.id}/complete`), { invalidate: [GOALS_KEY], success: "Goal completed — well done!", onDone: onClose });

  const dirty = progress !== goal.progress || note.trim() !== "";

  return (
    <>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={goal.status} />
          <Badge tone="gray">{goal.periodYear}</Badge>
          {goal.weight > 0 && <Badge tone="blue">Weight {goal.weight}%</Badge>}
          {due && <Badge tone={due.tone}>{due.text}</Badge>}
        </div>
        <h3 className="pt-1 text-[18px] font-semibold leading-snug">{goal.title}</h3>
        {owner && <p className="text-[13px] text-muted">{owner}</p>}
        {goal.description && <p className="text-[14px] leading-relaxed text-ink/80">{goal.description}</p>}
      </div>

      <div className="rounded-2xl bg-white/70 p-4">
        <div className="mb-2 flex items-end justify-between">
          <span className="text-[13px] font-medium text-ink/75">{hasKrs ? "Progress (from key results)" : "Progress"}</span>
          <span className="text-[28px] font-bold leading-none tracking-tight text-brand-800">{active && !readOnly && !hasKrs ? progress : goal.progress}%</span>
        </div>
        <ProgressBar value={active && !readOnly && !hasKrs ? progress : goal.progress} height="h-3" label="Goal progress" />
        {goal.progressNote && <p className="mt-3 rounded-xl bg-brand-50/90 px-3 py-2 text-[13px] italic leading-snug text-ink/80">“{goal.progressNote}”</p>}

        {active && !readOnly && !hasKrs && (
          <div className="mt-4 space-y-3">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              aria-label="Set progress"
              onChange={(e) => setProgress(Number(e.target.value))}
              className="h-11 w-full cursor-pointer accent-brand-600"
            />
            <Field label="Progress note (optional)" hint={`${note.length}/500`}>
              <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="min-h-20" placeholder="What moved this forward?" />
            </Field>
            <Button block loading={save.isPending} disabled={!dirty} onClick={() => save.mutate({ progress, ...(note.trim() ? { note: note.trim() } : {}) })}>
              Save progress
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h4 className="text-[15px] font-semibold">Key results</h4>
          {hasKrs && <span className="text-xs text-muted">{goal.keyResults.filter((k) => k.targetValue > 0 && k.currentValue >= k.targetValue).length}/{goal.keyResults.length} done</span>}
        </div>
        {hasKrs ? (
          goal.keyResults.map((kr) => <KeyResultRow key={kr.id} kr={kr} editable={active && !readOnly} />)
        ) : (
          <p className="rounded-2xl bg-white/60 px-3.5 py-3 text-[13px] text-muted">{readOnly ? "No key results on this goal." : "Break this goal into measurable key results (OKRs) and progress will track itself."}</p>
        )}
        {active && !readOnly && <AddKeyResult goalId={goal.id} />}
        {active && !readOnly && !hasKrs && <p className="text-xs text-muted">Adding a key result switches this goal to automatic progress.</p>}
      </div>

      {active && !readOnly && (
        <>
          {goal.progress < 100 && <Notice icon={<Flag size={16} />}>Completing a goal locks its progress. You can do this at any percentage.</Notice>}
          <ConfirmButton label="Mark goal as complete" message="Mark this goal as complete? It can't be reopened." confirmLabel="Complete goal" pending={complete.isPending} onConfirm={() => complete.mutate(undefined)} />
        </>
      )}
    </>
  );
}

export function GoalDetailSheet({ goal, readOnly, owner, onClose }: { goal: Goal | null; readOnly?: boolean; owner?: string; onClose: () => void }) {
  return (
    <Sheet open={!!goal} onClose={onClose} title={readOnly ? "Team goal" : "Goal"}>
      {goal && <GoalBody key={goal.id} goal={goal} readOnly={!!readOnly} owner={owner} onClose={onClose} />}
    </Sheet>
  );
}
