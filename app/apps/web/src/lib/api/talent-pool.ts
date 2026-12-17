import { apiRequest } from "./http";

export interface PoolTag {
  id: string;
  tag: string;
  createdAt: string;
}

/** A pooled candidate (zero applications). `tags` are the free tags typed at intake; `poolTags` are the managed, removable ones. */
export interface PoolCandidate {
  id: string;
  fullName: string;
  email: string;
  source: string;
  tags: string[];
  notes: string | null;
  createdAt: string;
  poolTags: PoolTag[];
}

export interface PoolTagCount {
  tag: string;
  count: number;
}

export function listPoolCandidates(tag?: string): Promise<PoolCandidate[]> {
  const query = tag ? `?tag=${encodeURIComponent(tag)}` : "";
  return apiRequest<PoolCandidate[]>(`/recruitment/talent-pool${query}`);
}

export function listPoolTagCounts(): Promise<PoolTagCount[]> {
  return apiRequest<PoolTagCount[]>("/recruitment/talent-pool/tags");
}

export function listCandidatePoolTags(candidateId: string): Promise<PoolTag[]> {
  return apiRequest<PoolTag[]>(`/recruitment/candidates/${candidateId}/pool-tags`);
}

export function addCandidatePoolTag(candidateId: string, tag: string): Promise<PoolTag> {
  return apiRequest<PoolTag>(`/recruitment/candidates/${candidateId}/pool-tags`, { method: "POST", body: JSON.stringify({ tag }) });
}

export function removeCandidatePoolTag(candidateId: string, tagId: string): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>(`/recruitment/candidates/${candidateId}/pool-tags/${tagId}`, { method: "DELETE" });
}
