import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AdminGate, useHasRole } from "../../components/AdminGate";
import { ErrorBanner, Field, PrimaryButton, fieldErrorsOf, generalErrorOf } from "../../components/FormBits";
import { Card } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { ApiError } from "../../lib/api/http";
import { applyCandidate, createCandidate, listOpenRequisitionsForReferral } from "../../lib/api/recruitment";
import { listPoolCandidates, listPoolTagCounts, type PoolCandidate } from "../../lib/api/talent-pool";
import { CandidatePoolTags } from "./CandidatePoolTags";

/**
 * W3·E06 Recruitment and ATS gap closure — talent pool. A candidate with
 * zero applications IS a pool candidate (see CandidateRepository.findPool) —
 * no separate pool entity. Tags make sourced candidates searchable for
 * future openings (filter chips below); nominating one to a requisition just
 * creates the normal Application row, same as the pipeline board's own flow,
 * which also takes them out of the pool.
 */
export function TalentPoolPage() {
  return (
    <AdminGate what="Talent Pool">
      <TalentPoolContent />
    </AdminGate>
  );
}

function TalentPoolContent() {
  const enabled = useHasRole();
  const queryClient = useQueryClient();
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [nominating, setNominating] = useState<string | null>(null);
  const [requisitionId, setRequisitionId] = useState("");

  const pool = useQuery({ queryKey: ["talent-pool", activeTag], queryFn: () => listPoolCandidates(activeTag ?? undefined), enabled });
  const tagCounts = useQuery({ queryKey: ["talent-pool-tags"], queryFn: listPoolTagCounts, enabled });
  const openRequisitions = useQuery({ queryKey: ["open-requisitions-referral"], queryFn: listOpenRequisitionsForReferral, enabled });

  const nominate = useMutation({
    mutationFn: (candidateId: string) => applyCandidate(requisitionId, candidateId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["talent-pool"] });
      void queryClient.invalidateQueries({ queryKey: ["talent-pool-tags"] });
      setNominating(null);
      setRequisitionId("");
    },
  });

  const totalInPool = activeTag === null ? pool.data?.length : undefined;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Talent Pool</h1>
          <p className="text-ink-muted">Sourced candidates not yet linked to a requisition — tag and hold them for future openings.</p>
        </div>
        <PrimaryButton onClick={() => setAdding(true)}>+ Add Sourced Candidate</PrimaryButton>
      </header>

      <Card title="Filter by tag">
        {tagCounts.isError ? (
          <p className="text-sm text-negative">Could not load tags.</p>
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by tag">
            <TagChip label="All" pressed={activeTag === null} onClick={() => setActiveTag(null)} count={totalInPool} />
            {tagCounts.data?.map((t) => (
              <TagChip key={t.tag} label={t.tag} count={t.count} pressed={activeTag?.toLowerCase() === t.tag.toLowerCase()} onClick={() => setActiveTag(t.tag)} />
            ))}
            {tagCounts.data?.length === 0 && !tagCounts.isLoading && <span className="text-sm text-ink-faint">No tags in use yet — add one to a candidate below.</span>}
          </div>
        )}
      </Card>

      <Card title={`${activeTag ? `Tagged “${activeTag}”` : "Pool"} (${pool.data?.length ?? 0})`}>
        <ErrorBanner error={nominate.error} />
        {pool.isLoading && <p className="text-ink-muted">Loading the talent pool…</p>}
        {pool.isError && <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-negative">Could not load the talent pool. {pool.error instanceof ApiError ? pool.error.message : ""}</p>}
        <ul className="space-y-3">
          {pool.data?.map((candidate) => (
            <PoolRow
              key={candidate.id}
              candidate={candidate}
              isNominating={nominating === candidate.id}
              onToggleNominate={() => {
                nominate.reset();
                setNominating(nominating === candidate.id ? null : candidate.id);
              }}
              requisitions={openRequisitions.data ?? []}
              requisitionId={requisitionId}
              onRequisitionChange={setRequisitionId}
              onConfirm={() => nominate.mutate(candidate.id)}
              busy={nominate.isPending}
            />
          ))}
        </ul>
        {pool.data?.length === 0 && (
          <p className="text-ink-muted">{activeTag ? `No pool candidates are tagged “${activeTag}”.` : "No sourced candidates in the pool yet."}</p>
        )}
      </Card>

      {adding && <AddCandidateModal onClose={() => setAdding(false)} />}
    </div>
  );
}

function TagChip({ label, count, pressed, onClick }: { label: string; count?: number; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-medium ${
        pressed ? "border-primary bg-primary text-white" : "border-border bg-surface text-ink-muted hover:border-primary hover:text-primary"
      }`}
    >
      {label}
      {count !== undefined && <span className={`ml-1.5 ${pressed ? "text-white/80" : "text-ink-faint"}`}>{count}</span>}
    </button>
  );
}

function PoolRow({
  candidate,
  isNominating,
  onToggleNominate,
  requisitions,
  requisitionId,
  onRequisitionChange,
  onConfirm,
  busy,
}: {
  candidate: PoolCandidate;
  isNominating: boolean;
  onToggleNominate: () => void;
  requisitions: { id: string; title: string }[];
  requisitionId: string;
  onRequisitionChange: (id: string) => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <li className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <div className="font-medium">{candidate.fullName}</div>
          <div className="break-all text-xs text-ink-faint">
            {candidate.email} · {candidate.source}
          </div>
          {candidate.notes && <p className="mt-1 text-xs text-ink-muted">{candidate.notes}</p>}
          <div className="mt-2">
            <CandidatePoolTags candidateId={candidate.id} intakeTags={candidate.tags} tags={candidate.poolTags} />
          </div>
        </div>
        <button
          type="button"
          aria-expanded={isNominating}
          onClick={onToggleNominate}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary"
        >
          Move to Requisition
        </button>
      </div>
      {isNominating && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm();
          }}
        >
          <label className="block w-full max-w-xs">
            <span className="mb-1 block text-xs font-medium text-ink-muted">Open requisition</span>
            <select required value={requisitionId} onChange={(e) => onRequisitionChange(e.target.value)} className="input">
              <option value="">Select requisition</option>
              {requisitions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <PrimaryButton type="submit" disabled={busy || !requisitionId}>
            {busy ? "Moving…" : "Confirm"}
          </PrimaryButton>
          {requisitions.length === 0 && <span className="text-xs text-ink-faint">There are no open requisitions to move this candidate to.</span>}
        </form>
      )}
    </li>
  );
}

function AddCandidateModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [notes, setNotes] = useState("");

  const create = useMutation({
    mutationFn: () =>
      createCandidate({
        fullName: fullName.trim(),
        email: email.trim(),
        tags: tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["talent-pool"] });
      void queryClient.invalidateQueries({ queryKey: ["talent-pool-tags"] });
      onClose();
    },
  });
  const errors = fieldErrorsOf(create.error);
  const general = generalErrorOf(create.error);

  return (
    <Modal title="Add Sourced Candidate" onClose={onClose}>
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
        <Field label="Full name" error={errors.fullName}>
          <input required minLength={2} maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} className="input" />
        </Field>
        <Field label="Email" error={errors.email}>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </Field>
        <Field label="Tags" hint="Comma-separated, e.g. Java, Senior" error={errors.tags}>
          <input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} className="input" />
        </Field>
        <Field label="Notes" error={errors.notes}>
          <textarea maxLength={1000} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="input" />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 font-medium">
            Cancel
          </button>
          <PrimaryButton type="submit" disabled={create.isPending}>
            {create.isPending ? "Saving…" : "Add to Pool"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
