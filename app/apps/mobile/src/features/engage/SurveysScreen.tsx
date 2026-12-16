import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Clock, Heart, Lock, PartyPopper, ShieldCheck, UserRoundCheck } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { relativeTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Notice, Screen, SectionTitle, Skeleton, Textarea, useToast } from "@/ui/kit";
import { cx, errMsg, isConflict, QueryError } from "./shared";
import type { Survey, SurveyQuestion } from "./types";

const KEY = ["engage", "surveys"] as const;
const MAX_TEXT = 1000;

interface Answer {
  rating?: number;
  text?: string;
}

const FACES = [
  { v: 1, face: "😞", label: "Very low" },
  { v: 2, face: "🙁", label: "Low" },
  { v: 3, face: "😐", label: "Neutral" },
  { v: 4, face: "🙂", label: "High" },
  { v: 5, face: "😄", label: "Very high" },
] as const;

const minutes = (s: Survey) => Math.max(1, Math.round(s.questions.reduce((n, q) => n + (q.type === "Text" ? 0.75 : 0.25), 0)));

/** Honest, specific copy: the API never returns who answered an anonymous survey and withholds results until 3+ people respond. */
function PrivacyNote({ survey }: { survey: Survey }) {
  return survey.isAnonymous ? (
    <Notice tone="green" icon={<ShieldCheck size={18} />}>
      <p className="font-semibold">This survey is anonymous</p>
      <p className="mt-0.5">Your name is never shown with your answers, to your manager or to HR. Results are reported only as a combined summary, and only once at least 3 people have responded.</p>
    </Notice>
  ) : (
    <Notice tone="amber" icon={<UserRoundCheck size={18} />}>
      <p className="font-semibold">This survey is not anonymous</p>
      <p className="mt-0.5">Your answers are linked to your name.</p>
    </Notice>
  );
}

export function SurveysScreen() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [justDone, setJustDone] = useState<string | null>(null);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => apiGet<Survey[]>("/experience/surveys/my"), refetchOnMount: "always" });

  const { pending, done } = useMemo(() => {
    const all = q.data ?? [];
    return { pending: all.filter((s) => s.status === "Published" && !s.hasResponded), done: all.filter((s) => s.hasResponded) };
  }, [q.data]);
  const active = activeId ? q.data?.find((s) => s.id === activeId) : undefined;

  if (active && !active.hasResponded) {
    return (
      <SurveyRun
        key={active.id}
        survey={active}
        onExit={() => setActiveId(null)}
        onDone={() => {
          qc.setQueryData<Survey[]>(KEY, (l) => l?.map((s) => (s.id === active.id ? { ...s, hasResponded: true } : s)));
          setJustDone(active.title);
          setActiveId(null);
        }}
      />
    );
  }

  return (
    <Screen title="Surveys" subtitle={pending.length ? `${pending.length} waiting for you` : undefined} back>
      {justDone && (
        <Notice tone="green" icon={<CheckCircle2 size={18} />}>
          Thanks! Your response to “{justDone}” was recorded.
        </Notice>
      )}
      {q.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : q.isError ? (
        <QueryError error={q.error} onRetry={() => void q.refetch()} what="Surveys" />
      ) : (
        <>
          {pending.length === 0 ? (
            <EmptyState icon={<ClipboardCheck size={26} />} title="You're all caught up" hint="No surveys need your input right now. We'll let you know when a new one opens." />
          ) : (
            <>
              <SectionTitle>Waiting for you</SectionTitle>
              {pending.map((s) => (
                <Card key={s.id} onClick={() => setActiveId(s.id)}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[16px] font-semibold leading-tight">{s.title}</p>
                    {s.type === "Pulse" && <Badge tone="blue">Pulse</Badge>}
                  </div>
                  {s.description && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{s.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-ink/75">
                      <Clock size={13} /> {s.questions.length} {s.questions.length === 1 ? "question" : "questions"} · ~{minutes(s)} min
                    </span>
                    {s.isAnonymous ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-1 font-semibold text-brand-800">
                        <Lock size={13} /> Anonymous
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fcebc8] px-2.5 py-1 font-semibold text-[#8a5a0b]">Not anonymous</span>
                    )}
                  </div>
                  <p className="mt-3 text-[14px] font-semibold text-brand-700">Start survey</p>
                </Card>
              ))}
            </>
          )}
          {done.length > 0 && (
            <>
              <SectionTitle>Completed</SectionTitle>
              <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
                {done.map((s) => (
                  <div key={s.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                    <CheckCircle2 size={20} className="shrink-0 text-brand-600" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{s.title}</p>
                      <p className="text-[12px] text-muted">{s.publishedAt ? `Opened ${relativeTime(s.publishedAt)}` : "Submitted"}</p>
                    </div>
                    <Badge tone="green">Done</Badge>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

/* --------------------------------- run --------------------------------- */

function SurveyRun({ survey, onExit, onDone }: { survey: Survey; onExit: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const questions = useMemo(() => [...survey.questions].sort((a, b) => a.sortOrder - b.sortOrder), [survey.questions]);
  const [step, setStep] = useState(-1); // -1 = intro, questions.length = thank-you
  const [answers, setAnswers] = useState<Record<string, Answer>>({});

  const submit = useMutation({
    mutationFn: () =>
      apiPost(`/experience/surveys/${survey.id}/responses`, {
        // The API wants exactly one entry per question; an unanswered question is sent without a value (skipped).
        answers: questions.map((q) => {
          const a = answers[q.id];
          return q.type === "Text" ? { questionId: q.id, ...(a?.text?.trim() ? { textValue: a.text.trim() } : {}) } : { questionId: q.id, ...(a?.rating ? { ratingValue: a.rating } : {}) };
        }),
      }),
    onSuccess: () => {
      setAnswers({}); // nothing about this response lingers client-side
      setStep(questions.length);
    },
    onError: (e) => {
      if (isConflict(e)) {
        toast.info("You've already answered this survey.");
        void qc.invalidateQueries({ queryKey: KEY });
        onExit();
        return;
      }
      toast.error(errMsg(e));
    },
  });

  if (step >= questions.length) {
    return (
      <Screen title="Thank you" back>
        <div className="flex flex-col items-center px-4 pb-4 pt-10 text-center">
          <div className="relative grid h-28 w-28 place-items-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-brand-300/40" />
            <span className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-brand-300 to-brand-600 text-white shadow-lg">
              <PartyPopper size={42} />
            </span>
          </div>
          <h2 className="mt-5 text-[24px] font-bold leading-tight">Thank you!</h2>
          <p className="mt-2 max-w-72 text-[15px] leading-snug text-ink/80">Your feedback helps shape a better place to work. We read every response.</p>
          {survey.isAnonymous && (
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-100/80 px-3.5 py-2 text-[13px] font-medium text-brand-800">
              <ShieldCheck size={15} /> Your answers were submitted anonymously
            </p>
          )}
          <Button block className="mt-8 max-w-xs" onClick={onDone}>
            Back to surveys
          </Button>
        </div>
      </Screen>
    );
  }

  if (step < 0) {
    return (
      <Screen title={survey.title} back>
        <div className="space-y-4 pt-2">
          <Card>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100/80 text-brand-700">
                <Heart size={22} />
              </span>
              <div className="min-w-0">
                <p className="text-[17px] font-semibold leading-tight">{survey.title}</p>
                <p className="text-[13px] text-muted">
                  {questions.length} {questions.length === 1 ? "question" : "questions"} · about {minutes(survey)} min{survey.type === "Pulse" ? " · Pulse" : ""}
                </p>
              </div>
            </div>
            {survey.description && <p className="mt-3 text-[14px] leading-snug text-ink/80">{survey.description}</p>}
          </Card>
          <PrivacyNote survey={survey} />
          <p className="px-1 text-[13px] text-muted">You can skip any question. You can't change your answers after you submit.</p>
          <Button block onClick={() => setStep(0)}>
            Start <ArrowRight size={18} />
          </Button>
        </div>
      </Screen>
    );
  }

  const question = questions[step]!;
  const last = step === questions.length - 1;
  const a = answers[question.id] ?? {};
  const answered = question.type === "Text" ? !!a.text?.trim() : !!a.rating;
  const set = (patch: Answer) => setAnswers((m) => ({ ...m, [question.id]: { ...m[question.id], ...patch } }));

  return (
    <Screen title={survey.title} subtitle={`Question ${step + 1} of ${questions.length}`} back>
      <div className="space-y-5 pt-1">
        <div className="h-2.5 overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={step + 1} aria-label="Survey progress">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-300 to-brand-600 transition-all duration-300" style={{ width: `${((step + 1) / questions.length) * 100}%` }} />
        </div>

        <Card>
          <h2 className="text-[19px] font-semibold leading-snug">{question.text}</h2>
          <div className="mt-5">
            {question.type === "Text" ? (
              <TextAnswer q={question} value={a.text ?? ""} anonymous={survey.isAnonymous} onChange={(text) => set({ text })} />
            ) : (
              <RatingAnswer value={a.rating} onChange={(rating) => set({ rating })} />
            )}
          </div>
        </Card>

        {survey.isAnonymous && (
          <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted">
            <Lock size={12} /> Anonymous. Your name isn't attached to this answer.
          </p>
        )}

        <div className="flex gap-3">
          <Button variant="outline" className="!px-4" aria-label="Previous" disabled={submit.isPending} onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft size={18} />
          </Button>
          {last ? (
            <Button className="flex-1" loading={submit.isPending} onClick={() => submit.mutate()}>
              {answered ? "Submit" : "Skip & submit"}
            </Button>
          ) : (
            <Button className="flex-1" onClick={() => setStep((s) => s + 1)}>
              {answered ? "Next" : "Skip"} <ArrowRight size={18} />
            </Button>
          )}
        </div>
      </div>
    </Screen>
  );
}

function RatingAnswer({ value, onChange }: { value?: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Rating from 1 to 5">
        {FACES.map((f) => {
          const on = value === f.v;
          return (
            <button
              key={f.v}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${f.v} of 5, ${f.label}`}
              onClick={() => onChange(f.v)}
              className={cx("flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border text-center transition active:scale-95", on ? "border-brand-600 bg-brand-100 ring-2 ring-brand-300/80" : "border-line bg-white/80")}
            >
              <span className={cx("text-[28px] leading-none transition", on ? "scale-110" : "grayscale-[40%]")} aria-hidden>{f.face}</span>
              <span className={cx("text-[13px] font-bold", on ? "text-brand-800" : "text-ink/60")}>{f.v}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between px-1 text-[12px] text-muted">
        <span>Low</span>
        <span>High</span>
      </div>
    </div>
  );
}

function TextAnswer({ q, value, anonymous, onChange }: { q: SurveyQuestion; value: string; anonymous: boolean; onChange: (v: string) => void }) {
  return (
    <div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, MAX_TEXT))}
        placeholder={anonymous ? "Share your thoughts. Avoid details that could identify you." : "Type your answer (optional)"}
        aria-label={q.text}
        className="min-h-36"
      />
      <p className="mt-1 text-right text-[12px] text-muted">{value.length}/{MAX_TEXT}</p>
    </div>
  );
}
