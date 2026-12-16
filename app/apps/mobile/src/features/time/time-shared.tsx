import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { ApiError, apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Button, EmptyState, ErrorState, Field, Notice, Sheet, Textarea } from "@/ui/kit";

/* ------------------------------ errors ------------------------------ */

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.friendly : (e as Error | null)?.message || "Please try again.");
export const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403;

/** Error state for a failed list: a 403 reads as "not available for your role", anything else offers a retry. */
export function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isForbidden(error)) {
    return <EmptyState icon={<Lock size={26} />} title="Not available for your role" hint="Ask your HR team if you think you should have access to this." />;
  }
  return <ErrorState message={errMsg(error)} onRetry={onRetry} />;
}

/* ------------------------------- dates ------------------------------- */
/* Everything is handled as "YYYY-MM-DD" strings (IST calendar days) and shifted with UTC maths, so DST/timezone drift cannot occur. */

export const ymd = (iso: string) => iso.slice(0, 10);
const toUtc = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

export function addDays(s: string, n: number): string {
  const d = toUtc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export const weekdayMon0 = (s: string) => (toUtc(s).getUTCDay() + 6) % 7;
export const mondayOf = (s: string) => addDays(s, -weekdayMon0(s));
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86_400_000);

/** "Mon, 16 Dec" — rendered in IST so a UTC-midnight date never slips a day. */
export const fmtDayLong = (s: string) => toUtc(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const fmtWeekday = (s: string) => toUtc(s).toLocaleDateString("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" });
export const fmtDayMonth = (s: string) => toUtc(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export const fmtFull = (s: string) => toUtc(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** "In 3 days", "Today", "Tomorrow", "Yesterday", "5 days ago". */
export function relativeDay(s: string, today: string): string {
  const n = daysBetween(today, s);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

/** "HH:mm" (24h) -> "9:30 AM". */
export function fmtClock(hhmm: string): string {
  const [h = "0", m = "0"] = hhmm.split(":");
  const hour = Number(h);
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${m.padStart(2, "0")} ${suffix}`;
}

export const fmtHours = (h: number) => `${Number.isInteger(h) ? h : Math.round(h * 100) / 100} h`;

/* ------------------------------- people ------------------------------- */

export interface Colleague {
  id: string;
  name: string;
  code: string;
  department: string | null;
}

interface RawEmployee {
  id: string;
  employeeCode: string;
  legalName: string;
  preferredName: string | null;
  status: string;
  department: { name: string } | null;
}

const HIDDEN = new Set(["Draft", "Separated", "Archived"]);

/**
 * GET /people/employees returns the full HR record to every user. Like the directory, only the work-appropriate
 * fields are copied out inside queryFn so personal data never reaches component state or the query cache.
 */
export function useColleagues(enabled = true) {
  return useQuery({
    queryKey: ["time", "colleagues"],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Colleague[]> => {
      const raw = await apiGet<RawEmployee[]>("/people/employees");
      return raw
        .filter((e) => !HIDDEN.has(e.status))
        .map((e) => ({ id: e.id, name: e.preferredName || e.legalName, code: e.employeeCode, department: e.department?.name ?? null }));
    },
  });
}

export function useCaps() {
  const { me } = useAuth();
  const caps = me?.capabilities;
  return { me, isManager: !!caps && (caps.isManager || caps.directReports > 0), isHr: !!caps?.isHr, canApprove: !!caps?.canApprove };
}

/* ----------------------------- small pieces ---------------------------- */

export function StatTile({ label, value, tone = "text-ink" }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="glass rounded-2xl p-3">
      <p className="text-[12px] font-medium text-muted">{label}</p>
      <p className={`mt-0.5 truncate text-[18px] font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export function KV({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

/* ---------------------------- approve / reject ---------------------------- */

export type Decision = "approve" | "reject";

export interface DecideTarget {
  /** POST target without the trailing /approve|/reject, e.g. `/workforce/overtime/<id>`. */
  basePath: string;
  requesterName: string;
  summary: string;
  decision: Decision;
}

/** Confirm sheet shared by overtime / timesheet / swap approvals. Reject requires a note (shared with the requester). Server errors keep the sheet open. */
export function DecideSheet({ target, onClose, onDone }: { target: DecideTarget | null; onClose: () => void; onDone: (t: DecideTarget) => void }) {
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  const decide = useMutation({
    mutationFn: ({ t, note }: { t: DecideTarget; note: string }) => apiPost(`${t.basePath}/${t.decision}`, { note: note.trim() || undefined }),
    onSuccess: (_d, v) => onDone(v.t),
  });

  useEffect(() => {
    setNote("");
    setTouched(false);
    decide.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.basePath, target?.decision]);

  const reject = target?.decision === "reject";
  const noteMissing = reject && !note.trim();

  const submit = () => {
    if (!target) return;
    setTouched(true);
    if (noteMissing) return;
    decide.mutate({ t: target, note });
  };

  return (
    <Sheet open={!!target} onClose={() => !decide.isPending && onClose()} title={reject ? "Reject request" : "Approve request"}>
      {target && (
        <>
          <div className="flex items-center gap-3 rounded-2xl bg-brand-50/80 p-3">
            <Avatar name={target.requesterName} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{target.requesterName}</p>
              <p className="truncate text-[13px] text-muted">{target.summary}</p>
            </div>
          </div>
          <Field label={reject ? "Reason for rejecting" : "Note (optional)"} error={touched && noteMissing ? "Please tell the requester why you're rejecting." : undefined} hint={`${note.length}/500`}>
            <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={reject ? "Required — shared with the requester" : "Add a comment for the requester"} />
          </Field>
          {decide.error && <Notice tone="red">{errMsg(decide.error)}</Notice>}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={onClose} disabled={decide.isPending}>
              Back
            </Button>
            <Button variant={reject ? "danger" : "primary"} loading={decide.isPending} onClick={submit}>
              {reject ? "Reject" : "Approve"}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Inline Approve / Reject pair used on team cards (44px touch targets via the md button size). */
export function DecideButtons({ onApprove, onReject }: { onApprove: () => void; onReject: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 pt-1">
      <Button variant="outline" onClick={onReject} className="h-11">
        Reject
      </Button>
      <Button onClick={onApprove} className="h-11">
        Approve
      </Button>
    </div>
  );
}
