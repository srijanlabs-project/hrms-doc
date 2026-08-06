import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { listTeamAppraisals, submitManagerReview } from "../../lib/api/performance";

/** Manager Self-Service "Performance reviews" gap closure — direct reports' appraisals awaiting this manager's review. */
export function ManagerPerformanceReviewsPanel() {
  const queryClient = useQueryClient();
  const appraisals = useQuery({ queryKey: ["appraisals-team"], queryFn: listTeamAppraisals });
  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});

  const reviewMutation = useMutation({
    mutationFn: ({ id, rating, comment }: { id: string; rating: number; comment?: string }) =>
      submitManagerReview(id, rating, comment),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["appraisals-team"] }),
  });
  const errorMessage = reviewMutation.error instanceof ApiError ? reviewMutation.error.message : undefined;

  const pending = appraisals.data?.filter((a) => a.selfSubmittedAt && !a.managerSubmittedAt) ?? [];
  if (pending.length === 0) return null;

  return (
    <Card title="Performance Reviews">
      <p className="mb-3 text-xs text-ink-faint">Direct reports who've submitted their self-review, awaiting your manager review.</p>
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <ul className="space-y-3">
        {pending.map((a) => (
          <li key={a.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium">
                {a.employee.legalName} <span className="text-xs text-ink-faint">({a.periodYear})</span>
              </span>
              <Badge tone="neutral">Self rating: {a.selfRating}/5</Badge>
            </div>
            {a.selfComments && <p className="mb-2 text-xs text-ink-faint">"{a.selfComments}"</p>}
            <div className="flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-muted">Your Rating (1-5)</span>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={ratings[a.id] ?? ""}
                  onChange={(e) => setRatings((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  className="input w-20"
                />
              </label>
              <label className="block flex-1 basis-40">
                <span className="mb-1 block text-xs font-medium text-ink-muted">Comments</span>
                <input
                  value={comments[a.id] ?? ""}
                  onChange={(e) => setComments((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  className="input w-full"
                />
              </label>
              <button
                type="button"
                disabled={!ratings[a.id] || reviewMutation.isPending}
                onClick={() => reviewMutation.mutate({ id: a.id, rating: Number(ratings[a.id]), comment: comments[a.id] || undefined })}
                className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                Submit Review
              </button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
