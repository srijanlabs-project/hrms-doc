import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Field, Notice, Sheet, Textarea } from "@/ui/kit";
import { ConfirmButton, cx, ErrorNotice, RATING_LABELS, RatingPicker, StepDots, Stars, useAction } from "./shared";
import type { Appraisal } from "./types";

export const APPRAISALS_KEY = ["growth", "appraisals"];
type Mode = "mine" | "team";
type Tone = "green" | "amber" | "red" | "blue" | "gray";

export function appraisalStatus(a: Appraisal, mode: Mode): { label: string; tone: Tone; needsAction: boolean } {
  if (mode === "mine") {
    if (a.status === "Draft") return { label: "Self-review due", tone: "amber", needsAction: true };
    if (a.status === "SelfSubmitted") return { label: "With your manager", tone: "blue", needsAction: false };
    if (a.status === "ManagerReviewed") return { label: "Awaiting finalisation", tone: "blue", needsAction: false };
    return { label: "Finalised", tone: "green", needsAction: false };
  }
  if (a.status === "Draft") return { label: "Awaiting self-review", tone: "gray", needsAction: false };
  if (a.status === "SelfSubmitted") return { label: "Ready for your review", tone: "amber", needsAction: true };
  if (a.status === "ManagerReviewed") return { label: "Ready to finalise", tone: "amber", needsAction: true };
  return { label: "Finalised", tone: "green", needsAction: false };
}

/* ------------------------------ stepper ------------------------------ */

function Stepper({ status }: { status: string }) {
  const idx = status === "Draft" ? 0 : status === "SelfSubmitted" ? 1 : status === "ManagerReviewed" ? 2 : 3;
  const steps = ["Self review", "Manager review", "Finalised"];
  return (
    <ol className="flex items-start">
      {steps.map((s, i) => {
        const done = i < idx || idx === 3;
        const current = i === idx;
        return (
          <li key={s} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex w-full items-center">
              <span className={cx("h-0.5 flex-1", i === 0 ? "opacity-0" : done || current ? "bg-brand-500" : "bg-brand-100")} />
              <span className={cx("grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold", done ? "bg-brand-600 text-white" : current ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "bg-slate-100 text-slate-400")}>
                {done ? <Check size={15} /> : i === idx ? <Clock size={14} /> : i + 1}
              </span>
              <span className={cx("h-0.5 flex-1", i === steps.length - 1 ? "opacity-0" : done ? "bg-brand-500" : "bg-brand-100")} />
            </div>
            <span className={cx("text-center text-[11px] leading-tight", current || done ? "font-semibold text-ink" : "text-muted")}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* --------------------------- guided review form --------------------------- */

function ReviewForm({ kind, subject, onSubmit, pending, error }: { kind: "self" | "manager"; subject: string; onSubmit: (rating: number, comments: string) => void; pending: boolean; error: unknown }) {
  const [step, setStep] = useState(0);
  const [rating, setRating] = useState<number | null>(null);
  const [comments, setComments] = useState("");
  const self = kind === "self";

  return (
    <div className="space-y-4 rounded-2xl bg-white/70 p-4">
      <StepDots step={step} total={3} />

      {step === 0 && (
        <div className="space-y-3">
          <div>
            <h4 className="text-[16px] font-semibold">{self ? "How would you rate your year?" : `How would you rate ${subject}?`}</h4>
            <p className="mt-0.5 text-[13px] text-muted">{self ? "Think about your results, collaboration and growth." : "Base this on goals, outcomes and behaviours this cycle."}</p>
          </div>
          <RatingPicker value={rating} onChange={setRating} />
          <Button block disabled={!rating} onClick={() => setStep(1)}>
            Next <ArrowRight size={18} />
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <div>
            <h4 className="text-[16px] font-semibold">{self ? "Tell your story" : "Your feedback"}</h4>
            <p className="mt-0.5 text-[13px] text-muted">{self ? "Highlight achievements, challenges and where you'd like to grow." : "Be specific — strengths, areas to develop and next steps."}</p>
          </div>
          <Field label="Comments (optional)" hint={`${comments.length}/2000`}>
            <Textarea value={comments} maxLength={2000} onChange={(e) => setComments(e.target.value)} className="min-h-36" placeholder={self ? "This year I…" : "What stood out was…"} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setStep(0)}>
              <ArrowLeft size={18} /> Back
            </Button>
            <Button onClick={() => setStep(2)}>
              Review <ArrowRight size={18} />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && rating && (
        <div className="space-y-3">
          <h4 className="text-[16px] font-semibold">Check and submit</h4>
          <div className="space-y-2 rounded-2xl bg-brand-50/90 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <Stars value={rating} size={20} />
              <span className="text-[13px] font-semibold text-brand-800">{RATING_LABELS[rating]}</span>
            </div>
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink/85">{comments.trim() || <span className="text-muted">No comments added.</span>}</p>
          </div>
          <Notice tone="amber">{self ? "Once submitted, your self-review can't be edited." : "Once submitted, your review can't be edited. You can finalise it afterwards."}</Notice>
          <ErrorNotice error={error} />
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setStep(1)} disabled={pending}>
              <ArrowLeft size={18} /> Back
            </Button>
            <Button loading={pending} onClick={() => onSubmit(rating, comments.trim())}>
              Submit
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ read-only blocks ------------------------------ */

function ReviewBlock({ title, rating, comments, when }: { title: string; rating: number | null; comments: string | null; when?: string | null }) {
  if (rating === null) return null;
  return (
    <div className="space-y-2 rounded-2xl bg-white/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[14px] font-semibold">{title}</h4>
        {when && <span className="text-[12px] text-muted">{fmtDate(when)}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <Stars value={rating} size={20} />
        <span className="text-[13px] font-semibold text-brand-800">{RATING_LABELS[rating]}</span>
      </div>
      {comments && <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink/85">{comments}</p>}
    </div>
  );
}

/* --------------------------------- sheet --------------------------------- */

function Body({ a, mode, onClose }: { a: Appraisal; mode: Mode; onClose: () => void }) {
  const st = appraisalStatus(a, mode);
  const person = a.employee.legalName;

  const self = useAction((v: { rating: number; comments: string }) => apiPost(`/performance/appraisals/${a.id}/self-review`, { rating: v.rating, ...(v.comments ? { comments: v.comments } : {}) }), {
    invalidate: [APPRAISALS_KEY],
    success: "Self-review submitted",
    inline: true,
    onDone: onClose,
  });
  const manager = useAction((v: { rating: number; comments: string }) => apiPost(`/performance/appraisals/${a.id}/manager-review`, { rating: v.rating, ...(v.comments ? { comments: v.comments } : {}) }), {
    invalidate: [APPRAISALS_KEY],
    success: `Review for ${person} submitted`,
    inline: true,
    onDone: onClose,
  });
  const finalize = useAction(() => apiPost(`/performance/appraisals/${a.id}/finalize`), { invalidate: [APPRAISALS_KEY], success: `Appraisal for ${person} finalised`, onDone: onClose });

  const finalised = a.status === "Finalized";
  // An employee only sees the manager's rating once the appraisal is finalised.
  const showManager = mode === "team" || finalised;

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Badge tone={st.tone}>{st.label}</Badge>
          <Badge tone="gray">{a.periodYear}</Badge>
        </div>
        <h3 className="text-[18px] font-semibold leading-snug">{mode === "team" ? person : `${a.periodYear} performance appraisal`}</h3>
        {mode === "team" && <p className="text-[13px] text-muted">{a.periodYear} appraisal · {a.employee.employeeCode}</p>}
      </div>

      <Stepper status={a.status} />

      {mode === "mine" && a.status === "Draft" && (
        <ReviewForm kind="self" subject={person} pending={self.isPending} error={self.error} onSubmit={(rating, comments) => self.mutate({ rating, comments })} />
      )}
      {mode === "mine" && a.status === "SelfSubmitted" && <Notice icon={<Clock size={16} />}>Your self-review is in. Your manager will review it next.</Notice>}
      {mode === "mine" && a.status === "ManagerReviewed" && <Notice icon={<Clock size={16} />}>Your manager has completed their review. You'll see the outcome once it's finalised.</Notice>}

      {mode === "team" && a.status === "Draft" && <Notice icon={<Clock size={16} />}>{person} hasn't submitted their self-review yet. You can review once they have.</Notice>}

      <ReviewBlock title={mode === "team" ? `${person.split(" ")[0]}'s self-review` : "Your self-review"} rating={a.selfRating} comments={a.selfComments} when={a.selfSubmittedAt} />

      {mode === "team" && a.status === "SelfSubmitted" && (
        <ReviewForm kind="manager" subject={person} pending={manager.isPending} error={manager.error} onSubmit={(rating, comments) => manager.mutate({ rating, comments })} />
      )}

      {showManager && <ReviewBlock title="Manager review" rating={a.managerRating} comments={a.managerComments} when={a.managerSubmittedAt} />}

      {mode === "team" && a.status === "ManagerReviewed" && (
        <ConfirmButton variant="primary" label="Finalise appraisal" message={`Finalise ${person}'s ${a.periodYear} appraisal? This locks both reviews.`} confirmLabel="Finalise" pending={finalize.isPending} onConfirm={() => finalize.mutate(undefined)} />
      )}

      {finalised && (
        <div className="rounded-2xl bg-brand-100/70 p-4 text-center">
          <p className="text-[12px] font-medium uppercase tracking-wide text-brand-800/80">{a.calibratedRating ? "Final (calibrated) rating" : "Final rating"}</p>
          <div className="mt-1.5 flex justify-center">
            <Stars value={a.calibratedRating ?? a.managerRating} size={24} />
          </div>
          <p className="mt-1 text-[14px] font-semibold text-brand-900">{RATING_LABELS[Math.round(a.calibratedRating ?? a.managerRating ?? 0)] ?? ""}</p>
          {a.finalizedAt && <p className="mt-0.5 text-[12px] text-muted">Finalised {fmtDate(a.finalizedAt)}</p>}
        </div>
      )}
    </>
  );
}

export function AppraisalSheet({ appraisal, mode, onClose }: { appraisal: Appraisal | null; mode: Mode; onClose: () => void }) {
  return (
    <Sheet open={!!appraisal} onClose={onClose} title={mode === "mine" ? "Appraisal" : "Team appraisal"}>
      {appraisal && <Body key={`${appraisal.id}-${appraisal.status}`} a={appraisal} mode={mode} onClose={onClose} />}
    </Sheet>
  );
}
