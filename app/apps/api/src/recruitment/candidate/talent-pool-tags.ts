/**
 * Pure helpers for the Talent Pool tag index. A pooled candidate carries two kinds of tags: the free tags
 * typed at intake (Candidate.tags) and the managed TalentPoolTag rows added later. Both count toward a
 * tag filter; matching is case-insensitive so "Java" and "java" are the same chip.
 */
export interface TaggedCandidate {
  tags: string[];
  poolTags: { tag: string }[];
}

export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

/** Every distinct tag (case-insensitive) on the candidate, normalized. */
export function candidateTagSet(candidate: TaggedCandidate): Set<string> {
  const set = new Set<string>();
  for (const t of candidate.tags) if (normalizeTag(t)) set.add(normalizeTag(t));
  for (const t of candidate.poolTags) if (normalizeTag(t.tag)) set.add(normalizeTag(t.tag));
  return set;
}

export function matchesTag(candidate: TaggedCandidate, tag: string | undefined): boolean {
  if (!tag) return true;
  const wanted = normalizeTag(tag);
  return wanted === "" || candidateTagSet(candidate).has(wanted);
}

/** Tag chips with the number of candidates carrying each, most-used first then alphabetical. Display text is the first spelling seen. */
export function buildTagCounts(candidates: TaggedCandidate[]): { tag: string; count: number }[] {
  const display = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const candidate of candidates) {
    for (const raw of [...candidate.tags, ...candidate.poolTags.map((p) => p.tag)]) {
      const key = normalizeTag(raw);
      if (key && !display.has(key)) display.set(key, raw.trim());
    }
    for (const key of candidateTagSet(candidate)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ tag: display.get(key) ?? key, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
