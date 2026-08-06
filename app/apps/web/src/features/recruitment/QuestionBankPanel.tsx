import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { createQuestion, deleteQuestion, listQuestionsAdmin } from "../../lib/api/recruitment";
import type { Requisition } from "../../lib/api/types";

/** "Online screening/assessment test engine" catalog gap closure — question bank management for one requisition's screening test. */
export function QuestionBankPanel({ requisition }: { requisition: Requisition }) {
  const queryClient = useQueryClient();
  const questions = useQuery({
    queryKey: ["recruitment-questions-admin", requisition.id],
    queryFn: () => listQuestionsAdmin(requisition.id),
  });

  const [questionText, setQuestionText] = useState("");
  const [options, setOptions] = useState(["", "", ""]);
  const [correctOptionIndex, setCorrectOptionIndex] = useState("0");
  const [points, setPoints] = useState("1");

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["recruitment-questions-admin", requisition.id] });

  const createMutation = useMutation({
    mutationFn: () =>
      createQuestion(requisition.id, {
        questionText,
        options: options.map((o) => o.trim()).filter(Boolean),
        correctOptionIndex: Number(correctOptionIndex),
        points: Number(points),
      }),
    onSuccess: () => {
      setQuestionText("");
      setOptions(["", "", ""]);
      setCorrectOptionIndex("0");
      setPoints("1");
      invalidate();
    },
  });

  const deleteMutation = useMutation({ mutationFn: (id: string) => deleteQuestion(id), onSuccess: invalidate });

  if (requisition.assessmentPassingScore == null) {
    return (
      <Card title="Screening Test Question Bank">
        <p className="text-sm text-ink-faint">
          No screening test gate is configured for this requisition — create a new requisition with "Screening test
          gate" enabled to use this.
        </p>
      </Card>
    );
  }

  return (
    <Card title="Screening Test Question Bank">
      <p className="mb-3 text-xs text-ink-faint">
        Passing score: {requisition.assessmentPassingScore}%
        {requisition.assessmentTimeLimitMinutes ? ` · Time limit: ${requisition.assessmentTimeLimitMinutes} min` : ""}
      </p>
      {createMutation.error instanceof ApiError && (
        <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{createMutation.error.message}</p>
      )}
      <form
        className="mb-4 space-y-2 border-b border-border pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
      >
        <input
          required
          placeholder="Question text"
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          className="input w-full"
        />
        <div className="flex flex-wrap gap-2">
          {options.map((opt, idx) => (
            <input
              key={idx}
              required
              placeholder={`Option ${idx + 1}`}
              value={opt}
              onChange={(e) => setOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))}
              className="input flex-1 basis-32"
            />
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Correct option</span>
            <select value={correctOptionIndex} onChange={(e) => setCorrectOptionIndex(e.target.value)} className="input w-20">
              {options.map((_, idx) => (
                <option key={idx} value={idx}>
                  #{idx + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Points</span>
            <input type="number" min="1" value={points} onChange={(e) => setPoints(e.target.value)} className="input w-20" />
          </label>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-surface-hover disabled:opacity-60"
          >
            {createMutation.isPending ? "Adding…" : "Add Question"}
          </button>
        </div>
      </form>

      <ul className="space-y-1">
        {questions.data?.map((q) => (
          <li key={q.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
            <span>
              {q.questionText}{" "}
              <span className="text-xs text-ink-faint">
                ({q.options.join(" / ")} — correct: #{q.correctOptionIndex + 1}, {q.points}pt)
              </span>
            </span>
            <button
              type="button"
              onClick={() => deleteMutation.mutate(q.id)}
              className="rounded-lg border border-border px-2 py-1 text-xs hover:border-negative hover:text-negative"
            >
              Remove
            </button>
          </li>
        ))}
        {questions.data?.length === 0 && <p className="text-xs text-ink-faint">No questions yet.</p>}
      </ul>
    </Card>
  );
}
