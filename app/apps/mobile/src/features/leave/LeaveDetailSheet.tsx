import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiPost } from "@/lib/api/client";
import { fmtDate, relativeTime } from "@/lib/format";
import { Badge, Button, Notice, Sheet, StatusBadge, useToast } from "@/ui/kit";
import { accentFor, fmtDays, fmtRange, HALF_LABEL, type LeaveRequest } from "./leave-utils";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-right text-[14px] font-medium">{children}</span>
    </div>
  );
}

export function LeaveDetailSheet({ request, onClose }: { request: LeaveRequest | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  const cancel = useMutation({
    mutationFn: (id: string) => apiPost<{ cancelled: true }>(`/leave/requests/${id}/cancel`),
    onSuccess: () => {
      toast.success("Request cancelled");
      qc.invalidateQueries({ queryKey: ["leave"] });
      qc.invalidateQueries({ queryKey: ["bootstrap"] });
      onClose();
    },
  });

  useEffect(() => {
    setConfirming(false);
    cancel.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);

  const r = request;
  const error = cancel.error instanceof ApiError ? cancel.error.friendly : cancel.error ? (cancel.error as Error).message : null;

  return (
    <Sheet open={!!r} onClose={onClose} title="Leave request">
      {r && (
        <>
          <div className="flex items-center justify-between">
            <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${accentFor(r.leaveType).chip}`}>{r.leaveType}</span>
            <StatusBadge status={r.status} />
          </div>

          <div className="divide-y divide-line/70 rounded-2xl border border-line/80 px-4">
            <Row label="Dates">{fmtRange(r.startDate, r.endDate)}</Row>
            <Row label="Duration">
              {fmtDays(r.days)}
              {r.halfDayPortion && <span className="ml-1.5 text-muted">({HALF_LABEL[r.halfDayPortion]})</span>}
            </Row>
            {r.lwpDays > 0 && (
              <Row label="Unpaid (LWP)">
                <Badge tone="amber">{fmtDays(r.lwpDays)}</Badge>
              </Row>
            )}
            <Row label="Submitted">{relativeTime(r.createdAt)}</Row>
            {r.decidedAt && <Row label={r.status === "Approved" ? "Approved on" : r.status === "Rejected" ? "Rejected on" : "Updated on"}>{fmtDate(r.decidedAt)}</Row>}
          </div>

          {r.reason && (
            <div>
              <p className="mb-1 text-[13px] font-medium text-ink/80">Your reason</p>
              <p className="rounded-xl bg-brand-50/80 px-3.5 py-3 text-[14px] leading-snug">{r.reason}</p>
            </div>
          )}

          {r.decisionNote && (
            <Notice tone={r.status === "Rejected" ? "red" : "blue"}>
              <p className="font-semibold">{r.status === "Rejected" ? "Reason for rejection" : "Approver's note"}</p>
              <p className="mt-0.5">{r.decisionNote}</p>
            </Notice>
          )}

          {r.status === "Pending" && !confirming && <Notice>Waiting for your approver to review this request.</Notice>}

          {error && <Notice tone="red">{error}</Notice>}

          {r.status === "Pending" &&
            (confirming ? (
              <div className="space-y-2.5">
                <Notice tone="amber">Cancel this leave request? You'll need to apply again if you change your mind.</Notice>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="secondary" onClick={() => setConfirming(false)} disabled={cancel.isPending}>
                    Keep request
                  </Button>
                  <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(r.id)}>
                    Yes, cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button block variant="danger" onClick={() => setConfirming(true)}>
                Cancel request
              </Button>
            ))}
        </>
      )}
    </Sheet>
  );
}
