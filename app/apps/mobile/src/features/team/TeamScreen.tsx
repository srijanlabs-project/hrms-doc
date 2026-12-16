import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckSquare, ChevronLeft, ChevronRight, UsersRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, todayIst } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, ErrorState, LoadingList, Screen, Skeleton } from "@/ui/kit";

/** GET /attendance/team?date= — one row per direct report. */
interface TeamEntry {
  employeeId: string;
  employeeCode: string;
  legalName: string;
  department: string | null;
  date: string;
  status: "Present" | "Absent" | "HalfDay" | "Not Marked" | string;
}
/** GET /mss/team-dashboard (subset used here). */
interface Dashboard {
  teamSize: number;
  pendingApprovals: { sourceType: "Leave" | "Expense" | "Travel" }[];
  pendingApprovalCount: number;
}
/** GET /mss/team-dashboard/analytics (subset) — approved leave for the next 30 days. */
interface TeamAnalytics {
  upcomingLeaveDays: { employeeName: string; leaveType: string; startDate: string; endDate: string }[];
}

type Bucket = "Present" | "HalfDay" | "Absent" | "NotMarked" | "OnLeave";
const BUCKETS: { key: Bucket; label: string; tone: "green" | "amber" | "red" | "gray" | "blue" }[] = [
  { key: "Present", label: "Present", tone: "green" },
  { key: "HalfDay", label: "Half day", tone: "amber" },
  { key: "Absent", label: "Absent", tone: "red" },
  { key: "OnLeave", label: "On leave", tone: "blue" },
  { key: "NotMarked", label: "Not marked", tone: "gray" },
];
const CHIP_ACTIVE: Record<string, string> = {
  green: "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white",
  amber: "bg-amber-500 text-white",
  red: "bg-red-600 text-white",
  gray: "bg-ink/70 text-white",
  blue: "bg-[#2a62a0] text-white",
};
const CHIP_IDLE: Record<string, string> = {
  green: "glass !text-brand-800",
  amber: "bg-[#fcebc8] text-[#8a5a0b]",
  red: "bg-red-100 text-red-700",
  gray: "glass !text-muted",
  blue: "bg-[#dcebfa] text-[#2a62a0]",
};

const shiftDate = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function dayLabel(date: string, today: string) {
  if (date === today) return "Today";
  if (date === shiftDate(today, -1)) return "Yesterday";
  return fmtDate(`${date}T06:00:00Z`, { weekday: "short", day: "numeric", month: "short" });
}

export function TeamScreen() {
  const { me } = useAuth();
  const nav = useNavigate();
  const today = todayIst();
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<Bucket | null>(null);

  const att = useQuery({ queryKey: ["team", "attendance", date], queryFn: () => apiGet<TeamEntry[]>(`/attendance/team?date=${date}`), refetchOnMount: "always" });
  const dash = useQuery({ queryKey: ["team", "dashboard"], queryFn: () => apiGet<Dashboard>("/mss/team-dashboard"), refetchOnMount: "always" });
  const analytics = useQuery({ queryKey: ["team", "analytics"], queryFn: () => apiGet<TeamAnalytics>("/mss/team-dashboard/analytics"), refetchOnMount: "always" });

  const rows = useMemo(() => {
    // Approved leave is only known from today onwards (the analytics window), so past days can't be annotated.
    const leaveByName = new Set(
      date < today ? [] : (analytics.data?.upcomingLeaveDays ?? []).filter((l) => l.startDate.slice(0, 10) <= date && l.endDate.slice(0, 10) >= date).map((l) => l.employeeName),
    );
    return [...(att.data ?? [])]
      .sort((a, b) => a.legalName.localeCompare(b.legalName, "en", { sensitivity: "base" }))
      .map((e) => {
        const bucket: Bucket =
          e.status === "Present" ? "Present" : e.status === "HalfDay" ? "HalfDay" : e.status === "Absent" ? "Absent" : leaveByName.has(e.legalName) ? "OnLeave" : "NotMarked";
        return { ...e, bucket };
      });
  }, [att.data, analytics.data, date, today]);

  const counts = useMemo(() => {
    const c: Record<Bucket, number> = { Present: 0, HalfDay: 0, Absent: 0, NotMarked: 0, OnLeave: 0 };
    rows.forEach((r) => (c[r.bucket] += 1));
    return c;
  }, [rows]);
  const shown = filter ? rows.filter((r) => r.bucket === filter) : rows;

  const leavePending = (dash.data?.pendingApprovals ?? []).filter((p) => p.sourceType === "Leave").length;
  const otherPending = (dash.data?.pendingApprovalCount ?? 0) - leavePending;

  if (me && !me.capabilities.isManager) {
    return (
      <Screen title="My team" back>
        <EmptyState icon={<UsersRound size={26} />} title="Managers only" hint="This page is for people who have direct reports." />
      </Screen>
    );
  }

  return (
    <Screen title="My team" subtitle={dash.data ? `${dash.data.teamSize} direct report${dash.data.teamSize === 1 ? "" : "s"}` : undefined} back>
      <Card onClick={() => nav("/approvals")} className={leavePending > 0 ? "!border-amber-200 !bg-[#fcebc8]/70" : undefined}>
        <div className="flex items-center gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${leavePending > 0 ? "bg-amber-100 text-amber-700" : "bg-brand-100/70 text-brand-700"}`}>
            <CheckSquare size={22} />
          </span>
          <div className="min-w-0 flex-1">
            {dash.isLoading ? (
              <Skeleton className="h-9 w-40" />
            ) : (
              <>
                <p className={`text-[15px] font-semibold ${leavePending > 0 ? "text-amber-900" : ""}`}>
                  {leavePending > 0 ? `${leavePending} pending leave request${leavePending === 1 ? "" : "s"}` : "No pending leave requests"}
                </p>
                <p className={`text-[13px] ${leavePending > 0 ? "text-amber-800" : "text-muted"}`}>
                  {otherPending > 0 ? `+ ${otherPending} other approval${otherPending === 1 ? "" : "s"} · ` : ""}Tap to open Approvals
                </p>
              </>
            )}
          </div>
          <ChevronRight size={18} className="shrink-0 text-muted/50" />
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <button aria-label="Previous day" onClick={() => setDate((d) => shiftDate(d, -1))} className="grid h-11 w-11 place-items-center rounded-full active:bg-brand-100/70">
            <ChevronLeft size={22} />
          </button>
          <button onClick={() => setDate(today)} disabled={date === today} aria-label="Jump to today" className="flex min-h-11 flex-col items-center justify-center px-3">
            <span className="text-[16px] font-semibold">{dayLabel(date, today)}</span>
            <span className="text-[12px] text-muted">{fmtDate(`${date}T06:00:00Z`)}</span>
          </button>
          <button aria-label="Next day" disabled={date >= today} onClick={() => setDate((d) => shiftDate(d, 1))} className="grid h-11 w-11 place-items-center rounded-full active:bg-brand-100/70 disabled:opacity-30">
            <ChevronRight size={22} />
          </button>
        </div>
      </Card>

      {att.isLoading ? (
        <LoadingList rows={5} />
      ) : att.isError ? (
        <ErrorState message={(att.error as Error).message} onRetry={() => void att.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<UsersRound size={26} />} title="No direct reports" hint="People who report to you will appear here with their daily attendance." />
      ) : (
        <>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by status">
            {BUCKETS.filter((b) => counts[b.key] > 0 || filter === b.key).map((b) => (
              <button
                key={b.key}
                aria-pressed={filter === b.key}
                onClick={() => setFilter((f) => (f === b.key ? null : b.key))}
                className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition ${filter === b.key ? CHIP_ACTIVE[b.tone] : CHIP_IDLE[b.tone]}`}
              >
                <span className="text-[16px] font-bold tabular-nums">{counts[b.key]}</span>
                {b.label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <EmptyState title="No one in this group" hint="Tap the chip again to see everyone." />
          ) : (
            <div className="glass divide-y divide-line/70 overflow-hidden rounded-[22px]">
              {shown.map((r) => {
                const b = BUCKETS.find((x) => x.key === r.bucket)!;
                return (
                  <div key={r.employeeId} className="flex min-h-[64px] items-center gap-3 px-4 py-2.5">
                    <Avatar name={r.legalName} size={42} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{r.legalName}</p>
                      <p className="truncate text-[13px] text-muted">{r.employeeCode}{r.department ? ` · ${r.department}` : ""}</p>
                    </div>
                    <Badge tone={b.tone}>{b.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
          {date === today && counts.NotMarked > 0 && (
            <p className="flex items-center gap-1.5 px-1 text-[12px] text-muted">
              <CalendarClock size={14} /> "Not marked" means no attendance has been recorded for that person yet today.
            </p>
          )}
        </>
      )}
    </Screen>
  );
}
