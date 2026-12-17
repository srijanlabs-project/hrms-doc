import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AdminGate } from "../../components/AdminGate";
import { ConfirmBody, ErrorBanner, Field, PrimaryButton, SecondaryButton, fieldErrorsOf, generalErrorOf } from "../../components/FormBits";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import {
  createAgency,
  createPlacement,
  endPlacement,
  listAgencies,
  listPlacements,
  type AgencyPlacement,
  type AgencyVendor,
} from "../../lib/api/agency";
import { listWorkers } from "../../lib/api/contractor";
import { ContractorSubNav } from "./ContractorSubNav";
import { formatDate, formatInr, todayInput } from "./contractor-util";

/**
 * Agency management: agency vendors (Vendor.category = Agency, with a commission %) and the placements that
 * link an external worker to the agency that supplied them. A worker has at most one placement record, ever
 * (the database enforces it), so a worker whose placement ended cannot be placed again — see the API's
 * AgencyPlacement.externalWorkerId unique key.
 */
export function AgenciesPage() {
  return (
    <AdminGate what="Agency management">
      <AgenciesContent />
    </AdminGate>
  );
}

function AgenciesContent() {
  const [filterVendorId, setFilterVendorId] = useState("");
  const [addingAgency, setAddingAgency] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [ending, setEnding] = useState<AgencyPlacement | null>(null);

  const agencies = useQuery({ queryKey: ["agencies"], queryFn: listAgencies });
  const placements = useQuery({ queryKey: ["agency-placements"], queryFn: () => listPlacements() });

  const activeByAgency = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of placements.data ?? []) if (p.status === "Active") counts.set(p.vendorId, (counts.get(p.vendorId) ?? 0) + 1);
    return counts;
  }, [placements.data]);

  const visiblePlacements = (placements.data ?? []).filter((p) => !filterVendorId || p.vendorId === filterVendorId);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Agencies</h1>
        <p className="text-ink-muted">Staffing agencies that supply contract workers, and the placements they have made.</p>
      </header>
      <ContractorSubNav />

      <Card title="Agencies" action={<PrimaryButton onClick={() => setAddingAgency(true)}>+ Add Agency</PrimaryButton>}>
        {agencies.isLoading && <p className="text-ink-muted">Loading agencies…</p>}
        {agencies.isError && <ErrorBanner error={agencies.error} fallback="Could not load agencies." />}
        {agencies.data && agencies.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-border text-xs uppercase text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-medium">Agency</th>
                  <th className="px-3 py-2 font-medium">Contact</th>
                  <th className="px-3 py-2 font-medium">Commission</th>
                  <th className="px-3 py-2 font-medium">Active placements</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {agencies.data.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">{a.name}</td>
                    <td className="px-3 py-3 text-xs text-ink-muted">
                      <div className="break-all">{a.contactEmail ?? "—"}</div>
                      <div>{a.contactPhone ?? ""}</div>
                    </td>
                    <td className="px-3 py-3">{a.commissionPercent != null ? `${a.commissionPercent}%` : "—"}</td>
                    <td className="px-3 py-3">{activeByAgency.get(a.id) ?? 0}</td>
                    <td className="px-3 py-3">
                      <Badge tone={a.isActive ? "positive" : "neutral"}>{a.isActive ? "Active" : "Inactive"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {agencies.data?.length === 0 && <p className="text-ink-muted">No agencies yet. Add one to start recording placements.</p>}
      </Card>

      <Card
        title="Placements"
        action={
          <PrimaryButton disabled={!agencies.data?.length} title={agencies.data?.length ? undefined : "Add an agency first"} onClick={() => setPlacing(true)}>
            + Place Worker
          </PrimaryButton>
        }
      >
        <div className="mb-3 max-w-xs">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Agency</span>
            <select value={filterVendorId} onChange={(e) => setFilterVendorId(e.target.value)} className="input">
              <option value="">All agencies</option>
              {agencies.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {placements.isLoading && <p className="text-ink-muted">Loading placements…</p>}
        {placements.isError && <ErrorBanner error={placements.error} fallback="Could not load placements." />}
        {visiblePlacements.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-border text-xs uppercase text-ink-faint">
                <tr>
                  <th className="px-3 py-2 font-medium">Worker</th>
                  <th className="px-3 py-2 font-medium">Agency</th>
                  <th className="px-3 py-2 font-medium">Placed on</th>
                  <th className="px-3 py-2 font-medium">Placement fee</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {visiblePlacements.map((p) => (
                  <tr key={p.id} className={`border-b border-border last:border-0 ${p.status === "Ended" ? "text-ink-faint" : ""}`}>
                    <td className="px-3 py-3 font-medium">{p.externalWorker.fullName}</td>
                    <td className="px-3 py-3">{p.vendor.name}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatDate(p.placementDate)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatInr(p.placementFee)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={p.status === "Active" ? "positive" : "neutral"}>{p.status}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {p.status === "Active" && (
                        <button type="button" onClick={() => setEnding(p)} className="text-xs font-semibold text-negative hover:underline">
                          End placement
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {placements.data && visiblePlacements.length === 0 && (
          <p className="text-ink-muted">{filterVendorId ? "This agency has no placements yet." : "No placements recorded yet."}</p>
        )}
      </Card>

      {addingAgency && <AddAgencyModal onClose={() => setAddingAgency(false)} />}
      {placing && <PlaceWorkerModal agencies={agencies.data ?? []} placements={placements.data ?? []} onClose={() => setPlacing(false)} />}
      {ending && <EndPlacementModal placement={ending} onClose={() => setEnding(null)} />}
    </div>
  );
}

function AddAgencyModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [commission, setCommission] = useState("");

  const create = useMutation({
    mutationFn: () =>
      createAgency({
        name: name.trim(),
        category: "Agency",
        contactEmail: email.trim() || undefined,
        contactPhone: phone.trim() || undefined,
        commissionPercent: commission.trim() === "" ? undefined : Number(commission),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["agencies"] });
      void queryClient.invalidateQueries({ queryKey: ["vendors"] });
      onClose();
    },
  });
  const errors = fieldErrorsOf(create.error);
  const general = generalErrorOf(create.error);
  const commissionInvalid = commission.trim() !== "" && !(Number(commission) >= 0 && Number(commission) <= 100);

  return (
    <Modal title="Add Agency" onClose={onClose}>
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
        <Field label="Agency name" error={errors.name}>
          <input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </Field>
        <Field label="Contact email" error={errors.contactEmail}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </Field>
        <Field label="Contact phone" error={errors.contactPhone}>
          <input maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} className="input" />
        </Field>
        <Field label="Commission (%)" hint="Optional, 0–100." error={errors.commissionPercent ?? (commissionInvalid ? "Must be between 0 and 100." : undefined)}>
          <input type="number" min={0} max={100} step="0.01" value={commission} onChange={(e) => setCommission(e.target.value)} className="input" />
        </Field>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending || commissionInvalid}>
            {create.isPending ? "Saving…" : "Add Agency"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function PlaceWorkerModal({ agencies, placements, onClose }: { agencies: AgencyVendor[]; placements: AgencyPlacement[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [vendorId, setVendorId] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [fee, setFee] = useState("");
  const [date, setDate] = useState(todayInput());

  const workers = useQuery({ queryKey: ["workers", "All"], queryFn: () => listWorkers() });
  const placedWorkerIds = useMemo(() => new Set(placements.map((p) => p.externalWorkerId)), [placements]);
  const available = (workers.data ?? []).filter((w) => !placedWorkerIds.has(w.id));
  const hiddenCount = (workers.data?.length ?? 0) - available.length;

  const create = useMutation({
    mutationFn: () => createPlacement({ vendorId, externalWorkerId: workerId, placementFee: Number(fee), placementDate: date }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["agency-placements"] });
      onClose();
    },
  });
  const errors = fieldErrorsOf(create.error);
  const general = generalErrorOf(create.error);

  return (
    <Modal title="Place Worker" onClose={onClose}>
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
        <Field label="Agency" error={errors.vendorId}>
          <select required value={vendorId} onChange={(e) => setVendorId(e.target.value)} className="input">
            <option value="">Select agency</option>
            {agencies.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="External worker"
          error={errors.externalWorkerId ?? (workers.isError ? "Could not load external workers." : undefined)}
          hint={hiddenCount > 0 ? `${hiddenCount} worker${hiddenCount === 1 ? " is" : "s are"} hidden because a placement is already recorded for them.` : undefined}
        >
          <select required value={workerId} onChange={(e) => setWorkerId(e.target.value)} className="input" disabled={workers.isLoading}>
            <option value="">{workers.isLoading ? "Loading workers…" : "Select worker"}</option>
            {available.map((w) => (
              <option key={w.id} value={w.id}>
                {w.fullName} — {w.vendor.name} ({w.category})
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Placement fee (₹)" error={errors.placementFee}>
            <input required type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="input" />
          </Field>
          <Field label="Placement date" error={errors.placementDate}>
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={create.isPending || !vendorId || !workerId || fee.trim() === ""}>
            {create.isPending ? "Placing…" : "Place Worker"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function EndPlacementModal({ placement, onClose }: { placement: AgencyPlacement; onClose: () => void }) {
  const queryClient = useQueryClient();
  const end = useMutation({
    mutationFn: () => endPlacement(placement.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["agency-placements"] });
      onClose();
    },
  });
  return (
    <Modal title="End placement" onClose={onClose}>
      <ConfirmBody
        message={
          <>
            End <strong>{placement.externalWorker.fullName}</strong>'s placement with <strong>{placement.vendor.name}</strong>? The placement is kept as history, but it cannot be reopened and the worker cannot be placed again.
          </>
        }
        confirmLabel="End placement"
        busy={end.isPending}
        error={end.error}
        onConfirm={() => end.mutate()}
        onCancel={onClose}
      />
    </Modal>
  );
}
