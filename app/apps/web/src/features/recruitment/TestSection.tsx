import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { ApiError } from "../../lib/api/http";
import { listQuestionsForTest, submitTest } from "../../lib/api/recruitment";

/** "Score-based auto-filter and stage-gating" catalog gap closure — submit the screening test on the candidate's behalf and see the auto-scored result. */
export function TestSection({
  applicationId,
  requisitionId,
  passingScore,
}: {
  applicationId: string;
  requisitionId: string;
  passingScore: number | null;
}) {
  const queryClient = useQueryClient();
  const questions = useQuery({
    queryKey: ["recruitment-questions-test", requisitionId],
    queryFn: () => listQuestionsForTest(requisitionId),
    enabled: passingScore != null,
  });

  const [answers, setAnswers] = useState<Record<string, number>>({});

  const submitMutation = useMutation({
    mutationFn: () =>
      submitTest(applicationId, {
        answers: Object.entries(answers).map(([questionId, selectedOptionIndex]) => ({ questionId, selectedOptionIndex })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["candidate-assessments"] });
    },
  });

  if (passingScore == null) return null;
  if (questions.data?.length === 0) {
    return <p className="mt-3 text-xs text-ink-faint">This requisition's screening test has no questions yet.</p>;
  }

  const allAnswered = !!questions.data && questions.data.every((q) => answers[q.id] != null);
  const result = submitMutation.data;
  const percent = result?.maxScore ? Math.round(((result.score ?? 0) / result.maxScore) * 100) : null;

  return (
    <div className="mt-3 rounded-lg border border-dashed border-border p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">Screening Test (pass ≥ {passingScore}%)</p>
      {submitMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{submitMutation.error.message}</p>
      )}
      {result && (
        <p className="mb-2 text-sm">
          Score: {result.score}/{result.maxScore} ({percent}%){" "}
          <Badge tone={percent != null && percent >= passingScore ? "positive" : "negative"}>
            {percent != null && percent >= passingScore ? "Passed" : "Not passed"}
          </Badge>
        </p>
      )}
      <ul className="space-y-2">
        {questions.data?.map((q) => (
          <li key={q.id} className="text-sm">
            <p className="mb-1">{q.questionText}</p>
            <div className="flex flex-wrap gap-3">
              {q.options.map((opt, idx) => (
                <label key={idx} className="flex items-center gap-1 text-xs">
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={answers[q.id] === idx}
                    onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                  />
                  {opt}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={!allAnswered || submitMutation.isPending}
        onClick={() => submitMutation.mutate()}
        className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-60"
      >
        {submitMutation.isPending ? "Submitting…" : "Submit Test"}
      </button>
    </div>
  );
}
