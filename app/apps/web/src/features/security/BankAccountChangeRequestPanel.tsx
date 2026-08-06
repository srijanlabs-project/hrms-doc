import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { ApiError } from "../../lib/api/http";
import {
  approveBankAccountChangeRequest,
  listPendingBankAccountChangeRequests,
  rejectBankAccountChangeRequest,
} from "../../lib/api/people-extras";

/** "Security: Maker-checker workflow for bank account changes" catalog gap closure — a checker must be a different user than the maker (enforced server-side via violatesSegregationOfDuties). */
export function BankAccountChangeRequestPanel() {
  const queryClient = useQueryClient();
  const requests = useQuery({ queryKey: ["bank-account-change-requests-pending"], queryFn: listPendingBankAccountChangeRequests });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["bank-account-change-requests-pending"] });

  const approveMutation = useMutation({ mutationFn: (id: string) => approveBankAccountChangeRequest(id), onSuccess: invalidate });
  const rejectMutation = useMutation({ mutationFn: (id: string) => rejectBankAccountChangeRequest(id), onSuccess: invalidate });
  const errorMessage = [approveMutation, rejectMutation].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  if (requests.data?.length === 0) return null;

  return (
    <Card title="Bank Account Change Requests">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <p className="mb-3 text-xs text-ink-faint">
        Maker-checker: you cannot approve a request you submitted yourself, even as an admin.
      </p>
      <ul className="space-y-2">
        {requests.data?.map((r) => (
          <li key={r.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex items-center justify-between">
              <span>
                <Badge tone="warning">Pending</Badge> {r.proposedAccountHolderName} — {r.proposedBankName}
                <code className="ml-2 rounded bg-canvas px-1.5 py-0.5 text-xs text-ink-faint">{r.proposedAccountNumber}</code>
              </span>
              <span className="flex gap-2">
                <button
                  onClick={() => approveMutation.mutate(r.id)}
                  className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  Approve
                </button>
                <button
                  onClick={() => rejectMutation.mutate(r.id)}
                  className="rounded-lg border border-border px-3 py-1 text-xs hover:bg-surface-hover"
                >
                  Reject
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
