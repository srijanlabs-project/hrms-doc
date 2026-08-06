import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { applyToPosition, getApplicationStatus, listOpenPositions } from "../../lib/api/careers";
import { ApiError } from "../../lib/api/http";

/**
 * "Candidate/career portal + job board integration" catalog gap closure —
 * the only unauthenticated page in the app, reached at /careers/:tenantCode.
 * No resume upload (resume parsing stays deferred) and no account/password —
 * a returning applicant is looked up by email.
 */
export function CareerPortalPage() {
  const { tenantCode = "" } = useParams<{ tenantCode: string }>();
  const openings = useQuery({ queryKey: ["career-openings", tenantCode], queryFn: () => listOpenPositions(tenantCode) });

  const [applyingTo, setApplyingTo] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  const applyMutation = useMutation({
    mutationFn: (requisitionId: string) => applyToPosition({ tenantCode, requisitionId, fullName, email }),
    onSuccess: () => {
      setFullName("");
    },
  });

  const [statusEmail, setStatusEmail] = useState("");
  const [statusRequisitionId, setStatusRequisitionId] = useState("");
  const [checkStatus, setCheckStatus] = useState(false);
  const statusQuery = useQuery({
    queryKey: ["career-status", tenantCode, statusEmail, statusRequisitionId],
    queryFn: () => getApplicationStatus(tenantCode, statusEmail, statusRequisitionId),
    enabled: checkStatus && !!statusEmail && !!statusRequisitionId,
  });

  return (
    <div className="min-h-screen bg-canvas px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Careers at {tenantCode}</h1>
          <p className="text-ink-muted">Open positions and application status — no account needed.</p>
        </header>

        <section className="rounded-(--radius-card) border border-border bg-surface p-6">
          <h2 className="mb-3 text-lg font-semibold">Open Positions</h2>
          {openings.isLoading && <p className="text-ink-muted">Loading…</p>}
          {openings.data?.length === 0 && <p className="text-ink-muted">No open positions right now.</p>}
          <ul className="space-y-3">
            {openings.data?.map((opening) => (
              <li key={opening.id} className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{opening.title}</div>
                    <div className="text-xs text-ink-faint">{opening.headcount} opening(s)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setApplyingTo(applyingTo === opening.id ? null : opening.id)}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
                  >
                    {applyingTo === opening.id ? "Cancel" : "Apply"}
                  </button>
                </div>

                {applyingTo === opening.id && (
                  <form
                    className="mt-3 space-y-2 border-t border-border pt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyMutation.mutate(opening.id);
                    }}
                  >
                    {applyMutation.error instanceof ApiError && (
                      <p className="rounded-lg bg-negative-soft px-3 py-2 text-negative">{applyMutation.error.message}</p>
                    )}
                    {applyMutation.isSuccess && applyMutation.variables === opening.id && (
                      <p className="rounded-lg bg-positive-soft px-3 py-2 text-positive">
                        Application submitted! Use the status checker below to track it.
                      </p>
                    )}
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-ink-muted">Full name</span>
                      <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="input w-full" />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-ink-muted">Email</span>
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="input w-full"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={applyMutation.isPending}
                      className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-hover disabled:opacity-60"
                    >
                      {applyMutation.isPending ? "Submitting…" : "Submit Application"}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-(--radius-card) border border-border bg-surface p-6">
          <h2 className="mb-3 text-lg font-semibold">Check Application Status</h2>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setCheckStatus(true);
            }}
          >
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Email</span>
              <input required type="email" value={statusEmail} onChange={(e) => setStatusEmail(e.target.value)} className="input" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-muted">Position</span>
              <select required value={statusRequisitionId} onChange={(e) => setStatusRequisitionId(e.target.value)} className="input">
                <option value="">Select a position</option>
                {openings.data?.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-hover">
              Check Status
            </button>
          </form>
          {statusQuery.isError && (
            <p className="mt-3 rounded-lg bg-negative-soft px-3 py-2 text-negative">
              {statusQuery.error instanceof ApiError ? statusQuery.error.message : "No application found."}
            </p>
          )}
          {statusQuery.data && (
            <p className="mt-3 text-sm">
              Stage: <span className="font-semibold">{statusQuery.data.stage}</span> · Applied{" "}
              {new Date(statusQuery.data.appliedAt).toLocaleDateString("en-IN")}
              {statusQuery.data.rejectionReason && ` · ${statusQuery.data.rejectionReason}`}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
