import { useEffect, useState, type ReactNode } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, Lock, Search, X } from "lucide-react";
import { ApiError, apiGet } from "@/lib/api/client";
import { EmptyState, ErrorState, Input, LoadingList, Select } from "@/ui/kit";

/* Small helpers shared by the workplace screens (assets, safety, onboarding, referrals, bookings, delegation, org chart, manager tools). */

export const errMsg = (e: unknown): string => (e instanceof ApiError ? e.friendly : e instanceof Error ? e.message : "Please try again.");

export const isStatus = (e: unknown, ...codes: number[]): boolean => e instanceof ApiError && codes.includes(e.status);

/** GET query that never retries auth/permission/not-found answers (they will not change on a retry). */
export function useGet<T>(key: readonly unknown[], load: () => Promise<T>, opts: { enabled?: boolean; staleTime?: number } = {}): UseQueryResult<T> {
  return useQuery<T>({
    queryKey: key,
    queryFn: load,
    enabled: opts.enabled,
    staleTime: opts.staleTime ?? 20_000,
    refetchOnMount: "always",
    retry: (count, e) => !isStatus(e, 401, 403, 404) && count < 1,
  });
}

export const getPath = <T,>(path: string) => () => apiGet<T>(path);

/**
 * Renders loading / error / forbidden / empty / data for one query so every section of a screen
 * degrades on its own (a 403 on one section never blanks the rest of the screen).
 */
export function Async<T>({
  query,
  rows = 3,
  isEmpty,
  empty,
  forbidden = "This isn't available for your role.",
  children,
}: {
  query: UseQueryResult<T>;
  rows?: number;
  isEmpty?: (d: T) => boolean;
  empty?: ReactNode;
  forbidden?: string;
  children: (d: T) => ReactNode;
}) {
  if (query.isLoading) return <LoadingList rows={rows} />;
  if (query.isError) {
    if (isStatus(query.error, 403)) return <EmptyState icon={<Lock size={24} />} title="Not available" hint={forbidden} />;
    return <ErrorState message={errMsg(query.error)} onRetry={() => void query.refetch()} />;
  }
  if (query.data === undefined) return null;
  if (empty && isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function SearchBar({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        enterKeyHint="search"
        className="glass h-12 w-full rounded-2xl pl-10 pr-11 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-600 focus:bg-white focus:ring-4 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange("")} className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-muted active:bg-brand-100/70">
          <X size={18} />
        </button>
      )}
    </div>
  );
}

/** Date input with a calendar icon; the native picker opens on tap anywhere in the field. */
export function DateInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Input
        {...p}
        type="date"
        className="relative pr-11 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
      />
      <CalendarDays size={20} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-700" />
    </div>
  );
}

export function SelectInput(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <Select {...p} className="pr-11" />
      <ChevronDown size={20} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}

/** A "YYYY-MM-DD" (or ISO) value from the API → the calendar date it represents, ignoring time zone shifts. */
export const dateOnly = (iso: string) => iso.slice(0, 10);

/** Whole days between two YYYY-MM-DD strings (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export const addDaysIso = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
