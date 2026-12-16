import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { ApiError } from "@/lib/api/client";
import { Badge, EmptyState, ErrorState } from "@/ui/kit";

/** Pay & benefits helpers shared by the money screens (travel, advances, per diem, loans, tax, benefits). */

export const errText = (e: unknown, fallback = "Something went wrong. Please try again.") =>
  e instanceof ApiError ? e.friendly : e instanceof Error ? e.message : fallback;

export const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403;

/** Query failure view: a 403 reads as "not for your role", anything else offers a retry. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isForbidden(error)) {
    return <EmptyState icon={<Lock size={26} />} title="Not available for your role" hint="Your account doesn't have access to this. Contact HR if you think that's a mistake." />;
  }
  return <ErrorState message={errText(error)} onRetry={onRetry} />;
}

/** Label / value line for detail sheets. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 break-words text-right font-medium">{children}</span>
    </div>
  );
}

type Tone = "amber" | "green" | "blue" | "red" | "gray";
/** Status → tag colour (design language: approved green, pending amber, rejected red, in-progress blue). */
const TONES: Record<string, Tone> = {
  pending: "amber",
  requested: "amber",
  intimated: "amber",
  declared: "amber",
  approved: "green",
  active: "green",
  enrolled: "green",
  completed: "green",
  settled: "green",
  verified: "green",
  paid: "blue",
  disbursed: "blue",
  underreview: "blue",
  proofsubmitted: "blue",
  rejected: "red",
  cancelled: "red",
  terminated: "red",
  closed: "gray",
  waived: "gray",
  expired: "gray",
};
const SPLIT = /([a-z])([A-Z])/g;
export const Status = ({ status }: { status: string }) => <Badge tone={TONES[status.toLowerCase()] ?? "gray"}>{status.replace(SPLIT, "$1 $2")}</Badge>;

/** Thin progress bar in the brand green. `tone` flips it amber when a cap is exceeded. */
export function Progress({ value, max, tone = "green", label }: { value: number; max: number; tone?: "green" | "amber"; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="h-2 w-full overflow-hidden rounded-full bg-brand-100">
      <div className={`h-full rounded-full transition-all ${tone === "amber" ? "bg-[#d99a2b]" : "bg-brand-600"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Whole days between two ISO dates, inclusive of both ends (a 1–2 Feb trip is 2 days). */
export function inclusiveDays(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/** "YYYY-MM-DD" → label for trip/date ranges. Dates arrive as UTC midnight, so format in UTC to avoid slipping a day. */
export const fmtDay = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
export const fmtDayShort = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "—");
export const fmtRange = (a: string, b: string) => (a.slice(0, 10) === b.slice(0, 10) ? fmtDay(a) : `${fmtDayShort(a)} – ${fmtDay(b)}`);

/** Indian financial year containing today, e.g. "2026-27". */
export function currentFy(now = new Date(Date.now() + 330 * 60_000)): string {
  const y = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** Strips a pasted value down to a plain non-negative number string. */
export const numStr = (v: string) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

/** Shape of a trip as returned by GET /travel/requests/my. */
export interface Trip {
  id: string;
  tripType: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  estimatedCost: number | null;
  purpose: string | null;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled" | "Completed" | string;
  decisionNote: string | null;
  decidedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export const TRIP_TYPES = [
  { value: "Business", label: "Business" },
  { value: "ClientVisit", label: "Client visit" },
  { value: "Training", label: "Training" },
  { value: "Relocation", label: "Relocation" },
  { value: "Emergency", label: "Emergency" },
] as const;
export const tripTypeLabel = (t: string) => TRIP_TYPES.find((x) => x.value === t)?.label ?? t;
