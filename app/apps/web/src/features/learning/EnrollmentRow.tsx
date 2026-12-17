import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { ApiError } from "../../lib/api/http";
import { completeEnrollment, listQuizQuestions, submitQuiz, withdrawEnrollment } from "../../lib/api/learning";
import type { LearningEnrollment } from "../../lib/api/types";
import { enrollmentStatusTone } from "./status-tone";

/** W3·E12 gap closure ("assessments") — a course with a passingScore requires submitting a score instead of a plain Mark Complete. */
export function EnrollmentRow({ enrollment }: { enrollment: LearningEnrollment }) {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["learning-enrollments-my"] });

  const [answers, setAnswers] = useState<Record<string, number>>({});

  const completeMutation = useMutation({ mutationFn: () => completeEnrollment(enrollment.id), onSuccess: invalidate });
  const withdrawMutation = useMutation({ mutationFn: () => withdrawEnrollment(enrollment.id), onSuccess: invalidate });
  const questionsQuery = useQuery({
    queryKey: ["learning-quiz", enrollment.course.id],
    queryFn: () => listQuizQuestions(enrollment.course.id),
    enabled: enrollment.course.passingScore !== null && (enrollment.status === "Enrolled" || enrollment.status === "Overdue"),
  });
  const questions = questionsQuery.data ?? [];
  const assessmentMutation = useMutation({
    mutationFn: () => submitQuiz(enrollment.id, questions.map((q) => ({ questionId: q.id, selectedOptionIndex: answers[q.id] ?? -1 })).filter((a) => a.selectedOptionIndex >= 0)),
    onSuccess: () => {
      invalidate();
      setAnswers({});
    },
  });
  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id] !== undefined);

  const isActive = enrollment.status === "Enrolled" || enrollment.status === "Overdue";
  const requiresAssessment = enrollment.course.passingScore !== null;
  const errorMessage = assessmentMutation.error instanceof ApiError ? assessmentMutation.error.message : undefined;

  return (
    <li className="rounded-lg border border-border p-3">
      <div className="flex items-center justify-between">
        <div>
          <span className="font-medium">{enrollment.course.title}</span>{" "}
          <Badge tone={enrollmentStatusTone(enrollment.status)}>{enrollment.status}</Badge>
          <p className="mt-1 text-xs text-ink-faint">
            {enrollment.course.durationHours}h {enrollment.course.isMandatory && "· Mandatory"}
            {enrollment.dueDate && ` · Due ${new Date(enrollment.dueDate).toLocaleDateString("en-IN")}`}
            {requiresAssessment && ` · Requires ${enrollment.course.passingScore}% to pass`}
          </p>
          {enrollment.assessmentScore !== null && (
            <p className="mt-1 text-xs text-ink-faint">
              Last attempt: {enrollment.assessmentScore}/{enrollment.assessmentMaxScore} —{" "}
              <Badge tone={enrollment.assessmentPassed ? "positive" : "negative"}>
                {enrollment.assessmentPassed ? "Passed" : "Not passed"}
              </Badge>
            </p>
          )}
        </div>
        {isActive && !requiresAssessment && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => completeMutation.mutate()}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              Mark Complete
            </button>
            <button
              type="button"
              onClick={() => withdrawMutation.mutate()}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
            >
              Withdraw
            </button>
          </div>
        )}
      </div>
      {isActive && requiresAssessment && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            assessmentMutation.mutate();
          }}
        >
          {errorMessage && <p className="w-full text-xs text-negative">{errorMessage}</p>}
          {questionsQuery.isLoading && <p className="w-full text-xs text-ink-faint">Loading quiz…</p>}
          {questionsQuery.isError && <p className="w-full text-xs text-negative">Couldn't load the quiz. Try again later.</p>}
          {!questionsQuery.isLoading && !questionsQuery.isError && questions.length === 0 && (
            <p className="w-full text-xs text-ink-faint">No quiz questions have been set up for this course yet. Ask HR.</p>
          )}
          {questions.map((q, i) => (
            <fieldset key={q.id} className="w-full">
              <legend className="mb-1 text-xs font-medium text-ink-muted">
                {i + 1}. {q.questionText}
              </legend>
              <div className="flex flex-col gap-1">
                {q.options.map((option, optionIndex) => (
                  <label key={optionIndex} className="flex items-center gap-2 text-xs">
                    <input type="radio" name={`q-${enrollment.id}-${q.id}`} checked={answers[q.id] === optionIndex} onChange={() => setAnswers((a) => ({ ...a, [q.id]: optionIndex }))} />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button
            type="submit"
            disabled={assessmentMutation.isPending || !allAnswered}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {assessmentMutation.isPending ? "Submitting…" : "Submit Quiz"}
          </button>
          <button
            type="button"
            onClick={() => withdrawMutation.mutate()}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
          >
            Withdraw
          </button>
        </form>
      )}
    </li>
  );
}
