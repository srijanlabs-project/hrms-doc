import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { Button, EmptyState, ErrorState, Notice, Sheet, Skeleton } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { LEARN_KEY, scorePct } from "./learning-data";
import { cx, ErrorNotice, errMsg, ProgressBar, useAction } from "./shared";
import type { Enrollment, QuizQuestion } from "./types";

function Body({ enrollment, onClose }: { enrollment: Enrollment; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Enrollment | null>(null);

  const qs = useQuery({
    queryKey: [...LEARN_KEY, "questions", enrollment.courseId],
    queryFn: () => apiGet<QuizQuestion[]>(`/learning/courses/${enrollment.courseId}/questions`),
    staleTime: 0,
    gcTime: 0,
  });
  const submit = useAction(
    (payload: { questionId: string; selectedOptionIndex: number }[]) => apiPost<Enrollment>(`/learning/enrollments/${enrollment.id}/submit-quiz`, { answers: payload }),
    { invalidate: [LEARN_KEY], inline: true, onDone: (r) => setResult(r) },
  );

  const retry = () => {
    setIdx(0);
    setAnswers({});
    setResult(null);
    submit.reset();
    void qs.refetch();
  };

  if (qs.isLoading) return <Skeleton className="h-64" />;
  if (qs.isError) return <ErrorState message={errMsg(qs.error)} onRetry={() => qs.refetch()} />;
  const questions = qs.data ?? [];

  if (questions.length === 0) {
    return (
      <>
        <EmptyState title="Quiz not ready yet" hint="No questions have been added to this course's assessment. Please check back soon or contact HR." />
        <Button block variant="outline" onClick={onClose}>
          Close
        </Button>
      </>
    );
  }

  /* ----------------------------- result ----------------------------- */
  if (result) {
    const passed = result.assessmentPassed === true;
    const pct = scorePct(result) ?? 0;
    const mark = result.course.passingScore ?? 0;
    return (
      <div className="space-y-4 text-center">
        <div className="flex justify-center pt-2">
          <Donut size={140} stroke={14} segments={pct > 0 ? [{ value: pct, color: passed ? "#6b8f3a" : "#e0a526" }, { value: 100 - pct, color: "transparent" }] : []}>
            <div>
              <p className="text-[34px] font-bold leading-none tracking-tight">{pct}%</p>
              <p className="mt-1 text-[12px] text-muted">
                {result.assessmentScore} of {result.assessmentMaxScore} pts
              </p>
            </div>
          </Donut>
        </div>
        <div className="space-y-1">
          <p className={cx("flex items-center justify-center gap-2 text-[20px] font-bold", passed ? "text-brand-800" : "text-[#8a5a0b]")}>
            {passed ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
            {passed ? "You passed!" : "Not quite yet"}
          </p>
          <p className="text-[14px] text-muted">{passed ? "This course is now marked as completed." : `You need ${mark}% to pass. Review the material and try again.`}</p>
        </div>
        {passed ? (
          <Button block onClick={onClose}>
            Done
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={retry}>
              <RotateCcw size={18} /> Try again
            </Button>
          </div>
        )}
      </div>
    );
  }

  /* ----------------------------- question ----------------------------- */
  const q = questions[idx]!;
  const chosen = answers[q.id];
  const last = idx === questions.length - 1;
  const answered = questions.filter((x) => answers[x.id] !== undefined).length;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-semibold text-brand-800">
            Question {idx + 1} of {questions.length}
          </span>
          <span className="text-muted">Pass mark {enrollment.course.passingScore}%</span>
        </div>
        <ProgressBar value={((idx + (chosen !== undefined ? 1 : 0)) / questions.length) * 100} label="Quiz progress" />
      </div>

      <h3 className="text-[18px] font-semibold leading-snug">{q.questionText}</h3>

      <div role="radiogroup" aria-label={q.questionText} className="space-y-2.5">
        {q.options.map((opt, i) => {
          const on = chosen === i;
          return (
            <button
              key={i}
              role="radio"
              aria-checked={on}
              onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))}
              className={cx("flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99]", on ? "border-brand-500 bg-brand-100 ring-2 ring-brand-200" : "border-line bg-white/80")}
            >
              <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold", on ? "bg-brand-600 text-white" : "bg-brand-100/80 text-brand-800")}>{String.fromCharCode(65 + i)}</span>
              <span className="text-[15px] leading-snug">{opt}</span>
            </button>
          );
        })}
      </div>

      {q.points > 1 && <p className="text-center text-xs text-muted">Worth {q.points} points</p>}
      <ErrorNotice error={submit.error} />
      {last && answered < questions.length && <Notice tone="amber">Answer every question to submit — use Back to find the ones you skipped.</Notice>}

      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" disabled={idx === 0 || submit.isPending} onClick={() => setIdx((i) => i - 1)}>
          <ArrowLeft size={18} /> Back
        </Button>
        {last ? (
          <Button loading={submit.isPending} disabled={answered < questions.length} onClick={() => submit.mutate(questions.map((x) => ({ questionId: x.id, selectedOptionIndex: answers[x.id]! })))}>
            Submit
          </Button>
        ) : (
          <Button disabled={chosen === undefined} onClick={() => setIdx((i) => i + 1)}>
            Next <ArrowRight size={18} />
          </Button>
        )}
      </div>
    </div>
  );
}

export function QuizSheet({ enrollment, onClose }: { enrollment: Enrollment | null; onClose: () => void }) {
  return (
    <Sheet open={!!enrollment} onClose={onClose} title={enrollment ? enrollment.course.title : "Quiz"}>
      {enrollment && <Body key={enrollment.id} enrollment={enrollment} onClose={onClose} />}
    </Sheet>
  );
}
