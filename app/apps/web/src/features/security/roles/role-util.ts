import { useQuery } from "@tanstack/react-query";
import { listPermissionSuggestions, type SuggestedPermission } from "../../../lib/api/role-catalog";

/**
 * Permission codes that API routes enforce with @RequiresPermission(). The list lives in the API
 * (security/role-catalog/permission-catalog.ts) and is fetched, so the two cannot drift.
 * Defining one of these codes switches enforcement ON for that action in this tenant.
 */
export function usePermissionSuggestions(): { suggestions: SuggestedPermission[]; enforced: Record<string, string> } {
  const query = useQuery({ queryKey: ["role-catalog", "suggestions"], queryFn: listPermissionSuggestions, staleTime: 5 * 60_000 });
  const suggestions = query.data ?? [];
  return { suggestions, enforced: Object.fromEntries(suggestions.map((s) => [s.code, s.enforces])) };
}

export const CODE_PATTERN = /^[a-z][a-z0-9_.-]*$/;

export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}
