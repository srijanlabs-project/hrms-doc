import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AdminGate } from "../../components/AdminGate";
import { ConfirmBody, ErrorBanner, Field, PrimaryButton, SecondaryButton, fieldErrorsOf, generalErrorOf } from "../../components/FormBits";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { createContract, listContracts, terminateContract, updateContract, type ContractStatus, type ContractorContractRow } from "../../lib/api/contractor-contracts";
import { listWorkers } from "../../lib/api/contractor";
import type { ExternalWorker } from "../../lib/api/types";
import { ContractorSubNav } from "./ContractorSubNav";
import { formatDate, toDateInput, todayInput } from "./contractor-util";

const EXPIRY_WARNING_DAYS = 30;
const STATUS_FILTERS = ["All", "Active", "Upcoming", "Expired", "Superseded"] as const;

const STATUS_TONE: Record<ContractStatus, BadgeTone> = { Active: "positive", Upcoming: "info", Expired: "negative", Superseded: "neutral" };

/** Warning chip text for a current contract that is about to end, or has just ended. Null when nothing needs flagging. */
function expiryChip(row: ContractorContractRow): { tone: BadgeTone; text: string } | null {
  if (!row.isCurrent || row.daysToEnd === null) return null;
  if (row.status === "Active" && row.daysToEnd <= EXPIRY_WARNING_DAYS) {
    return { tone: "warning", text: row.daysToEnd === 0 ? "Ends today" : `Ends in ${row.daysToEnd} day${row.daysToEnd === 1 ? "" : "s"}` };
  }
  if (row.status === "Expired") {
    const ago = Math.abs(row.daysToEnd);
    return { tone: "negative", text: `Expired ${ago} day${ago === 1 ? "" : "s"} ago` };
  }
  return null;
}

/**
 * Contractor contracts: the renewal history of each external worker's engagement. A worker's newest contract is
 * its "current" one (editable, can be terminated); older ones are read-only history. Contracts carry dates only —
 * there is no value/rate field in the data model.
 */
export function ContractsPage() {
  return (
    <AdminGate what="Contractor contracts">
      <ContractsContent />
    </AdminGate>
  );
}

type Dialog =
  | { kind: "create"; workerId?: string; startDate?: string; endDate?: string }
  | { kind: "edit"; row: ContractorContractRow }
  | { kind: "terminate"; row: ContractorContractRow }
  | null;

function ContractsContent() {
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);

  const contracts = useQuery({ queryKey: ["contractor-contracts"], queryFn: () => listContracts() });
  const workers = useQuery({ queryKey: ["workers", "All"], queryFn: () => listWorkers() });

  const rows = (contracts.data ?? []).filter((r) => {
    if (status !== "All" && r.status !== status) return false;
    if (expiringOnly && !(r.isCurrent && r.status === "Active" && r.daysToEnd !== null && r.daysToEnd <= EXPIRY_WARNING_DAYS)) return false;
    if (search.trim() && !r.worker.fullName.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });
  const expiringCount = (contracts.data ?? []).filter((r) => r.isCurrent && r.status === "Active" && r.daysToEnd !== null && r.daysToEnd <= EXPIRY_WARNING_DAYS).length;

  const withoutContract = useMemo(() => {
    const have = new Set((contracts.data ?? []).map((r) => r.externalWorkerId));
    return (workers.data ?? []).filter((w) => !have.has(w.id));
  }, [contracts.data, workers.data]);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Contractor Contracts</h1>
        <p className="text-ink-muted">Contract periods and renewals for external workers, with early warning before they end.</p>
      </header>
      <ContractorSubNav />

      <Card
        title="Contracts"
        action={<PrimaryButton onClick={() => setDialog({ kind: "create" })}>+ New / Renew Contract</PrimaryButton>}
      >
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="input w-40">
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Worker</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" className="input w-52" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} />
            Ending within {EXPIRY_WARNING_DAYS} days
            {expiringCount > 0 && <Badge tone="warning">{expiringCount}</Badge>}
          </label>
        </div>

        {contracts.isLoading && <p className="text-ink-muted">Loading contracts…</p>}
        {contracts.isError && <ErrorBanner error={contracts.error} fallback="Could not load contracts." />}
        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-border text-xs uppercase text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-medium">Worker</th>
                  <th className="px-3 py-2 font-medium">Contract</th>
                  <th className="px-3 py-2 font-medium">Start</th>
                  <th className="px-3 py-2 font-medium">End</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const chip = expiryChip(r);
                  return (
                    <tr key={r.id} className={`border-b border-border last:border-0 ${r.isCurrent ? "" : "text-ink-faint"}`}>
                      <td className="px-3 py-3">
                        <div className="font-medium">{r.worker.fullName}</div>
                        <div className="text-xs text-ink-faint">
                          {r.worker.vendorName} · {r.worker.category}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">{r.renewalNumber === 0 ? "Original" : `Renewal ${r.renewalNumber}`}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{formatDate(r.startDate)}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{formatDate(r.endDate)}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                          {chip && <Badge tone={chip.tone}>{chip.text}</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        {r.isCurrent && (
                          <span className="inline-flex gap-3">
                            <button type="button" onClick={() => setDialog({ kind: "edit", row: r })} className="text-xs font-semibold text-primary hover:underline">
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: "create", workerId: r.externalWorkerId })}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              Renew
                            </button>
                            {r.status !== "Expired" && (
                              <button type="button" onClick={() => setDialog({ kind: "terminate", row: r })} className="text-xs font-semibold text-negative hover:underline">
                                Terminate
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {contracts.data && rows.length === 0 && (
          <p className="text-ink-muted">{contracts.data.length === 0 ? "No contracts recorded yet." : "No contracts match these filters."}</p>
        )}
      </Card>

      {withoutContract.length > 0 && (
        <Card title={`Workers with no contract on record (${withoutContract.length})`}>
          <p className="mb-3 text-sm text-ink-muted">These workers only have the contract dates entered when they were created. Record a contract to start their renewal history.</p>
          <ul className="space-y-2">
            {withoutContract.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                <span>
                  <span className="font-medium">{w.fullName}</span>
                  <span className="ml-2 text-xs text-ink-faint">
                    {w.vendor.name} · {formatDate(w.contractStartDate)} – {formatDate(w.contractEndDate)}
                  </span>
                </span>
                <SecondaryButton onClick={() => setDialog({ kind: "create", workerId: w.id, startDate: toDateInput(w.contractStartDate), endDate: toDateInput(w.contractEndDate) })}>
                  Record contract
                </SecondaryButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {dialog?.kind === "create" && (
        <ContractFormModal
          workers={workers.data ?? []}
          workersLoading={workers.isLoading}
          initialWorkerId={dialog.workerId}
          initialStart={dialog.startDate}
          initialEnd={dialog.endDate}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "edit" && <EditContractModal row={dialog.row} onClose={() => setDialog(null)} />}
      {dialog?.kind === "terminate" && <TerminateModal row={dialog.row} onClose={() => setDialog(null)} />}
    </div>
  );
}

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["contractor-contracts"] });
  void queryClient.invalidateQueries({ queryKey: ["workers"] });
}

function ContractFormModal({
  workers,
  workersLoading,
  initialWorkerId,
  initialStart,
  initialEnd,
  onClose,
}: {
  workers: ExternalWorker[];
  workersLoading: boolean;
  initialWorkerId?: string;
  initialStart?: string;
  initialEnd?: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [workerId, setWorkerId] = useState(initialWorkerId ?? "");
  const [start, setStart] = useState(initialStart ?? todayInput());
  const [end, setEnd] = useState(initialEnd ?? "");

  const create = useMutation({
    mutationFn: () => createContract({ externalWorkerId: workerId, startDate: start, endDate: end }),
    onSuccess: () => {
      invalidateAll(queryClient);
      onClose();
    },
  });
  const errors = fieldErrorsOf(create.error);
  const general = generalErrorOf(create.error);
  const endBeforeStart = start !== "" && end !== "" && end < start;

  return (
    <Modal title="New / Renew Contract" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        {general && (
          <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-negative">
            {general}
          </p>
        )}
        <Field label="External worker" error={errors.externalWorkerId} hint="If the worker already has a contract, this records a renewal that replaces it.">
          <select required value={workerId} onChange={(e) => setWorkerId(e.target.value)} className="input" disabled={workersLoading}>
            <option value="">{workersLoading ? "Loading workers…" : "Select worker"}</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.fullName} — {w.vendor.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" error={errors.startDate}>
            <input required type="date" value={start} onChange={(e) => setStart(e.target.value)} className="input" />
          </Field>
          <Field label="End date" error={errors.endDate ?? (endBeforeStart ? "The end date cannot be before the start date." : undefined)}>
            <input required type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} className="input" />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending || !workerId || !start || !end || endBeforeStart}>
            {create.isPending ? "Saving…" : "Save Contract"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function EditContractModal({ row, onClose }: { row: ContractorContractRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [start, setStart] = useState(toDateInput(row.startDate));
  const [end, setEnd] = useState(toDateInput(row.endDate));
  const unchanged = start === toDateInput(row.startDate) && end === toDateInput(row.endDate);

  const update = useMutation({
    mutationFn: () => updateContract(row.id, { startDate: start, endDate: end }),
    onSuccess: () => {
      invalidateAll(queryClient);
      onClose();
    },
  });
  const errors = fieldErrorsOf(update.error);
  const general = generalErrorOf(update.error);
  const endBeforeStart = start !== "" && end !== "" && end < start;

  return (
    <Modal title={`Edit contract — ${row.worker.fullName}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate();
        }}
      >
        {general && (
          <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-negative">
            {general}
          </p>
        )}
        <p className="text-sm text-ink-muted">The worker's own contract dates are updated to match.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" error={errors.startDate}>
            <input required type="date" value={start} onChange={(e) => setStart(e.target.value)} className="input" />
          </Field>
          <Field label="End date" error={errors.endDate ?? (endBeforeStart ? "The end date cannot be before the start date." : undefined)}>
            <input required type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} className="input" />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={update.isPending || unchanged || !start || !end || endBeforeStart}>
            {update.isPending ? "Saving…" : "Save Changes"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function TerminateModal({ row, onClose }: { row: ContractorContractRow; onClose: () => void }) {
  const queryClient = useQueryClient();
  const terminate = useMutation({
    mutationFn: () => terminateContract(row.id),
    onSuccess: () => {
      invalidateAll(queryClient);
      onClose();
    },
  });
  return (
    <Modal title="Terminate contract" onClose={onClose}>
      <ConfirmBody
        message={
          <>
            End <strong>{row.worker.fullName}</strong>'s contract now? Its end date moves to yesterday, so it reads as Expired, and the worker's access is revoked the next time the contract-expiry sweep runs (nightly, or on demand
            from the Workers page). This cannot be undone here — to reverse it, record a new contract.
          </>
        }
        confirmLabel="Terminate contract"
        busy={terminate.isPending}
        error={terminate.error}
        onConfirm={() => terminate.mutate()}
        onCancel={onClose}
      />
    </Modal>
  );
}
