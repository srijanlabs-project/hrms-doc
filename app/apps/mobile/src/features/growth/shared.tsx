import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, Lock, Star } from "lucide-react";
import { ApiError, apiGet } from "@/lib/api/client";
import { todayIst } from "@/lib/format";
import { Badge, Button, EmptyState, ErrorState, Input, LoadingList, Notice, Select, useToast } from "@/ui/kit";
import type { RosterMember } from "./types";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ------------------------------ errors ------------------------------ */

export const errMsg = (e: unknown) => (e as { friendly?: string; message?: string } | null)?.friendly ?? (e as Error | null)?.message ?? "Please try again.";
export const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403;
/** One retry for transient failures, none for 403 (a permission answer won't change on retry). */
export const retryUnlessForbidden = (count: number, e: Error) => !isForbidden(e) && count < 1;

export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return <Notice tone="red">{errMsg(error)}</Notice>;
}

/* ------------------------------ queries ----------------------------- */

/** Loading skeleton → 403-aware error → children. Keeps every list screen's states consistent. */
export function QueryView<T>({ q, rows = 3, rowClass, forbiddenHint, children }: { q: UseQueryResult<T>; rows?: number; rowClass?: string; forbiddenHint?: string; children: (data: T) => ReactNode }) {
  if (q.isLoading) return rowClass ? <SkeletonRows rows={rows} className={rowClass} /> : <LoadingList rows={rows} />;
  if (q.isError) {
    if (isForbidden(q.error)) return <EmptyState icon={<Lock size={26} />} title="Not available for your role" hint={forbiddenHint ?? "You don't have access to this section."} />;
    return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  }
  return <>{children(q.data as T)}</>;
}

function SkeletonRows({ rows, className }: { rows: number; className: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cx("animate-pulse rounded-[22px] bg-slate-200/80", className)} />
      ))}
    </div>
  );
}

/** Direct reports (id → name). Only fetched for managers; /mss/team-dashboard is the manager-scoped roster. */
export function useRoster(enabled: boolean) {
  return useQuery({
    queryKey: ["growth", "roster"],
    queryFn: async () => (await apiGet<{ roster: RosterMember[] }>("/mss/team-dashboard")).roster,
    enabled,
    staleTime: 5 * 60_000,
    retry: retryUnlessForbidden,
  });
}

export const nameOf = (roster: RosterMember[] | undefined, employeeId: string) => roster?.find((r) => r.id === employeeId)?.legalName ?? "Team member";

/* ----------------------------- mutations ---------------------------- */

/** Mutation + toast + invalidate in one place. `inline` keeps the error for the caller to render inside a sheet instead of toasting. */
export function useAction<V, R = unknown>(fn: (v: V) => Promise<R>, opts: { invalidate: string[][]; success?: string; inline?: boolean; onDone?: (r: R, v: V) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r, v) => {
      await Promise.all(opts.invalidate.map((k) => qc.invalidateQueries({ queryKey: k })));
      if (opts.success) toast.success(opts.success);
      opts.onDone?.(r, v);
    },
    onError: (e) => {
      if (!opts.inline) toast.error(errMsg(e));
    },
  });
}

/** Two-step confirm used for irreversible actions (complete, cancel, finalize, withdraw). */
export function ConfirmBar({ message, confirmLabel, onConfirm, onCancel, pending, danger }: { message: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; pending?: boolean; danger?: boolean }) {
  return (
    <div className="space-y-3 rounded-2xl bg-brand-50/90 p-3.5">
      <p className="text-[14px] font-medium leading-snug">{message}</p>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={onCancel} disabled={pending}>
          Not now
        </Button>
        <Button variant={danger ? "danger" : "primary"} loading={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

/** Button that reveals a ConfirmBar in place of itself. */
export function ConfirmButton({ label, message, confirmLabel, onConfirm, pending, variant = "outline", danger }: { label: string; message: string; confirmLabel: string; onConfirm: () => void; pending?: boolean; variant?: "outline" | "primary" | "secondary" | "ghost"; danger?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <ConfirmBar
        message={message}
        confirmLabel={confirmLabel}
        pending={pending}
        danger={danger}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          onConfirm();
        }}
      />
    );
  }
  return (
    <Button block variant={variant} onClick={() => setAsking(true)}>
      {label}
    </Button>
  );
}

/* ------------------------------- visuals ---------------------------- */

const BAR_TONES = { brand: "bg-gradient-to-r from-brand-300 to-brand-600", amber: "bg-gradient-to-r from-[#f1cf80] to-[#d99a22]", red: "bg-gradient-to-r from-[#f0a3a1] to-[#e76e6b]", gray: "bg-slate-300" };

export function ProgressBar({ value, tone = "brand", height = "h-2.5", label }: { value: number; tone?: keyof typeof BAR_TONES; height?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className={cx("w-full overflow-hidden rounded-full bg-brand-100/80", height)}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", BAR_TONES[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Whole days from today (IST) to a date-only value; negative when past. */
export function daysFromToday(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const a = Date.parse(`${todayIst()}T00:00:00Z`);
  const b = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export const RATING_LABELS: Record<number, string> = { 1: "Needs improvement", 2: "Below expectations", 3: "Meets expectations", 4: "Exceeds expectations", 5: "Outstanding" };

export function Stars({ value, size = 16 }: { value: number | null; size?: number }) {
  const v = Math.round(value ?? 0);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={value ? `${value} out of 5` : "Not rated"}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= v ? "fill-[#e0a526] text-[#e0a526]" : "text-slate-300"} />
      ))}
    </span>
  );
}

/** 1–5 tap rating with a live caption. 48px targets, keyboard/AT friendly radio group. */
export function RatingPicker({ value, onChange }: { value: number | null; onChange: (n: number) => void }) {
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Rating" className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value !== null && n <= value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} — ${RATING_LABELS[n]}`}
              onClick={() => onChange(n)}
              className={cx("grid h-14 place-items-center rounded-2xl border transition active:scale-95", on ? "border-brand-500 bg-brand-100 text-[#d99a22]" : "border-line bg-white/80 text-slate-300")}
            >
              <Star size={26} className={on ? "fill-[#e0a526] text-[#e0a526]" : ""} />
            </button>
          );
        })}
      </div>
      <p className={cx("min-h-5 text-center text-[14px] font-semibold", value ? "text-brand-800" : "text-muted")}>{value ? `${value} · ${RATING_LABELS[value]}` : "Tap a star to rate"}</p>
    </div>
  );
}

/** Small "step x of y" dots used by guided forms. */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx("h-1.5 flex-1 rounded-full transition", i <= step ? "bg-brand-600" : "bg-brand-100")} />
      ))}
    </div>
  );
}

/* ------------------------------- inputs ----------------------------- */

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

/** Small round icon tile used at the left of cards. */
export function IconTile({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "amber" | "blue" | "gray" }) {
  const tones = { green: "bg-brand-100/80 text-brand-700", amber: "bg-[#fcebc8] text-[#8a5a0b]", blue: "bg-[#dcebfa] text-[#2a62a0]", gray: "bg-slate-100 text-slate-500" };
  return <div className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", tones[tone])}>{children}</div>;
}

const PILL: Record<string, { label: string; tone: "green" | "amber" | "red" | "blue" | "gray" }> = {
  Enrolled: { label: "In progress", tone: "blue" },
  Overdue: { label: "Overdue", tone: "red" },
  Completed: { label: "Completed", tone: "green" },
  Withdrawn: { label: "Withdrawn", tone: "gray" },
  Scheduled: { label: "Scheduled", tone: "blue" },
  Cancelled: { label: "Cancelled", tone: "red" },
};

/** Status chip for enrollments and check-ins, whose words the shared StatusBadge doesn't colour (Overdue, Scheduled…). */
export function StatusPill({ status }: { status: string }) {
  const p = PILL[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={p.tone}>{p.label}</Badge>;
}
