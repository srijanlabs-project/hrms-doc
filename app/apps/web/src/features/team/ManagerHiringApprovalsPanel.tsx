import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import { approveRequisition, listPendingRequisitionsForMe } from "../../lib/api/recruitment";

/** Manager Self-Service "Hiring approvals" gap closure — requisitions this manager is the linked hiring manager for. */
export function ManagerHiringApprovalsPanel() {
  const queryClient = useQueryClient();
  const requisitions = useQuery({ queryKey: ["requisitions-pending-for-me"], queryFn: listPendingRequisitionsForMe });

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveRequisition(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["requisitions-pending-for-me"] }),
  });
  const errorMessage = approveMutation.error instanceof ApiError ? approveMutation.error.message : undefined;

  if (requisitions.data?.length === 0) return null;

  return (
    <Card title="Hiring Approvals">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <ul className="space-y-2">
        {requisitions.data?.map((r) => (
          <li key={r.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
            <div>
              <span className="font-medium">{r.title}</span>
              <p className="text-xs text-ink-faint">
                {r.headcount} opening{r.headcount > 1 ? "s" : ""} · {r.department?.name ?? "No department"}
              </p>
            </div>
            <button
              type="button"
              disabled={approveMutation.isPending}
              onClick={() => approveMutation.mutate(r.id)}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              Approve
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
