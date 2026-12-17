import { apiRequest } from "./http";

export type SearchResultType = "Employee" | "Department" | "Announcement";

export interface SearchResult {
  type: SearchResultType;
  id: string;
  label: string;
  snippet: string;
}

/** Full-text search across entities (server enforces tenant scoping and the 2-character minimum). */
export function globalSearch(q: string, signal?: AbortSignal): Promise<SearchResult[]> {
  return apiRequest(`/platform/search?q=${encodeURIComponent(q)}`, { signal });
}
