import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import { fieldErrorsOf, generalErrorOf } from "../../components/FormBits";
import { addCandidatePoolTag, listCandidatePoolTags, removeCandidatePoolTag, type PoolTag } from "../../lib/api/talent-pool";

/** Intake tags are typed when a candidate is created and are read-only here; pool tags can be added and removed. */
export function CandidatePoolTags({ candidateId, intakeTags = [], tags }: { candidateId: string; intakeTags?: string[]; tags: PoolTag[] }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["talent-pool"] });
    void queryClient.invalidateQueries({ queryKey: ["talent-pool-tags"] });
    void queryClient.invalidateQueries({ queryKey: ["candidate-pool-tags", candidateId] });
  };

  const add = useMutation({
    mutationFn: (tag: string) => addCandidatePoolTag(candidateId, tag),
    onSuccess: () => {
      setDraft("");
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: (tagId: string) => removeCandidatePoolTag(candidateId, tagId), onSuccess: refresh });

  const tagError = fieldErrorsOf(add.error).tag;
  const otherError = generalErrorOf(add.error) ?? generalErrorOf(remove.error);
  const inputId = `pool-tag-${candidateId}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {intakeTags.map((tag) => (
          <span key={`intake-${tag}`} className="inline-block rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-muted" title="Added when the candidate was created">
            {tag}
          </span>
        ))}
        {tags.map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-2 pr-1 text-xs font-medium text-primary">
            {t.tag}
            <button
              type="button"
              aria-label={`Remove tag ${t.tag}`}
              disabled={remove.isPending}
              onClick={() => remove.mutate(t.id)}
              className="rounded-full p-0.5 hover:bg-primary hover:text-white disabled:opacity-50"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {intakeTags.length === 0 && tags.length === 0 && <span className="text-xs text-ink-faint">No tags yet</span>}
      </div>
      <form
        className="mt-2 flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) add.mutate(draft);
        }}
      >
        <div className="w-44">
          <label htmlFor={inputId} className="sr-only">
            Add a tag
          </label>
          <input id={inputId} maxLength={60} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a tag…" className="input py-1 text-xs" aria-invalid={Boolean(tagError)} />
        </div>
        <button
          type="submit"
          disabled={add.isPending || !draft.trim()}
          className="rounded-lg border border-border px-3 py-1 text-xs font-semibold hover:border-primary disabled:opacity-60"
        >
          {add.isPending ? "Adding…" : "Add"}
        </button>
      </form>
      {tagError && (
        <p role="alert" className="mt-1 text-xs text-negative">
          {tagError}
        </p>
      )}
      {otherError && (
        <p role="alert" className="mt-1 text-xs text-negative">
          {otherError}
        </p>
      )}
    </div>
  );
}

/** For places that only know the candidate id (e.g. the pipeline's candidate picker): loads the pool tags, then renders the editor. */
export function CandidatePoolTagsLoader({ candidateId, intakeTags }: { candidateId: string; intakeTags?: string[] }) {
  const tags = useQuery({ queryKey: ["candidate-pool-tags", candidateId], queryFn: () => listCandidatePoolTags(candidateId) });
  if (tags.isLoading) return <p className="text-xs text-ink-faint">Loading tags…</p>;
  if (tags.isError) return <p className="text-xs text-negative">Could not load this candidate's tags.</p>;
  return <CandidatePoolTags candidateId={candidateId} intakeTags={intakeTags} tags={tags.data ?? []} />;
}
