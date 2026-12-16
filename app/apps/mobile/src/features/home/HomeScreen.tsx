import { useQuery } from "@tanstack/react-query";
import { Bell, CalendarCheck, CheckSquare, ClipboardList, FileText, Fingerprint, Megaphone, Menu, Users, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import type { Announcement, AttendanceDay } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDateShort, fmtTime, relativeTime, todayIst } from "@/lib/format";
import { Avatar, Badge, Card, ListCard, ListRow, Screen, SectionTitle, Skeleton } from "@/ui/kit";

interface LeaveLite { status: string; days: number; startDate: string }

const greeting = () => {
  const h = new Date(Date.now() + 330 * 60_000).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** Month-to-date numbers for the "This Month" card. Leave counts approved leave days that start this month. */
function useMonthStats() {
  const month = todayIst().slice(0, 7);
  const days = useQuery({ queryKey: ["attendance", "month-stats", month], queryFn: () => apiGet<AttendanceDay[]>(`/attendance/my?from=${month}-01&to=${todayIst()}`), staleTime: 60_000 });
  const leave = useQuery({ queryKey: ["leave", "my"], queryFn: () => apiGet<LeaveLite[]>("/leave/requests/my"), staleTime: 60_000 });
  if (days.isLoading || leave.isLoading) return null;
  const rows = days.data ?? [];
  const present = rows.filter((d) => d.status === "Present").length + rows.filter((d) => d.status === "HalfDay").length * 0.5;
  const absent = rows.filter((d) => d.status === "Absent").length;
  const leaveDays = (leave.data ?? []).filter((l) => l.status === "Approved" && l.startDate.slice(0, 7) === month).reduce((a, l) => a + l.days, 0);
  return { present, leave: leaveDays, absent };
}

export function HomeScreen() {
  const { me } = useAuth();
  const nav = useNavigate();
  const stats = useMonthStats();
  const news = useQuery({ queryKey: ["announcements"], queryFn: () => apiGet<Announcement[]>("/communications/announcements"), staleTime: 120_000 });
  if (!me) return null;
  const { capabilities: caps, counts, attendance } = me;

  const tiles = [
    { icon: CalendarCheck, label: "Apply Leave", to: "/leave?apply=1" },
    { icon: Fingerprint, label: "Attendance", to: "/attendance" },
    { icon: FileText, label: "Payslip", to: "/payslips" },
    { icon: Wallet, label: "Reimbursement", to: "/expenses?new=1" },
    { icon: ClipboardList, label: "My Requests", to: "/requests" },
    caps.isManager ? { icon: Users, label: "My Team", to: "/team" } : { icon: Users, label: "Directory", to: "/directory" },
  ];

  const checkedIn = attendance.nextDirection === "Out";
  const todayText = !attendance.firstIn ? "Not checked in yet" : checkedIn ? `Checked in at ${fmtTime(attendance.firstIn)}` : `Checked out at ${fmtTime(attendance.lastOut)}`;
  const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  return (
    <Screen bare>
      <div className="space-y-4 px-4 pb-6">
        <div className="pt-safe">
        <div className="flex items-center justify-between pt-3">
          <button onClick={() => nav("/more")} aria-label="Menu" className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70"><Menu size={24} /></button>
          <button onClick={() => nav("/notifications")} aria-label="Notifications" className="relative grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70">
            <Bell size={23} />
            {counts.unreadNotifications > 0 && <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-[#fff9ef]" />}
          </button>
        </div>
        </div>

        <button onClick={() => nav("/profile")} className="flex w-full items-center gap-4 text-left">
          <Avatar name={me.employee.name} size={64} />
          <div className="min-w-0">
            <p className="truncate text-[24px] font-bold leading-tight tracking-tight">Hi {me.employee.name.split(" ")[0]} <span className="inline-block origin-[70%_70%]">👋</span></p>
            <p className="text-[14px] text-ink/70">{greeting()} — good to see you back!</p>
          </div>
        </button>

        <button onClick={() => nav("/attendance")} className="glass flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left active:bg-white/90">
          <span className={`h-2.5 w-2.5 rounded-full ${checkedIn ? "bg-brand-600" : "bg-slate-300"}`} />
          <span className="flex-1 text-[13px] font-medium text-ink/85">{todayText}</span>
          <span className="text-[12px] font-semibold text-brand-700">{checkedIn ? "Check out" : attendance.firstIn ? "View" : "Check in"} ›</span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          {tiles.map(({ icon: Icon, label, to }) => (
            <button key={label} onClick={() => nav(to)} className="glass flex h-[104px] flex-col items-center justify-center gap-2.5 rounded-[22px] text-[14px] font-medium active:bg-white/90">
              <Icon size={30} strokeWidth={1.6} className="text-brand-700" />
              {label}
            </button>
          ))}
        </div>

        <Card className="!p-0">
          <p className="px-4 pt-4 text-[16px] font-semibold">This Month</p>
          <div className="m-3 grid grid-cols-3 divide-x divide-line rounded-2xl bg-white/60 py-3 text-center">
            {[
              { v: stats?.present, label: "Present", cls: "text-ink" },
              { v: stats?.leave, label: "Leave", cls: "text-[#d9742f]" },
              { v: stats?.absent, label: "Absent", cls: "text-ink" },
            ].map((s) => (
              <div key={s.label}>
                <p className={`text-[24px] font-bold leading-none ${s.cls}`}>{s.v === undefined ? "–" : fmtNum(s.v)}</p>
                <p className="mt-1.5 text-[13px] text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </Card>

        {caps.canApprove && counts.pendingApprovals > 0 && (
          <Card onClick={() => nav("/approvals")} className="!bg-[#fcebc8]/70">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/70 text-[#8a5a0b]"><CheckSquare size={22} /></span>
              <div className="flex-1">
                <p className="text-[15px] font-semibold text-[#6b4408]">{counts.pendingApprovals} waiting for your approval</p>
                <p className="text-[13px] text-[#7a4f0a]">Tap to review</p>
              </div>
            </div>
          </Card>
        )}

        <SectionTitle>Announcements</SectionTitle>
        {news.isLoading ? (
          <Skeleton className="h-24" />
        ) : (news.data ?? []).length === 0 ? (
          <Card><p className="text-center text-[13px] text-muted">Nothing new right now.</p></Card>
        ) : (
          <ListCard>
            {(news.data ?? []).slice(0, 4).map((a) => (
              <ListRow
                key={a.id}
                icon={<Megaphone size={18} />}
                title={a.title}
                subtitle={a.publishedAt ? (Date.now() - new Date(a.publishedAt).getTime() < 7 * 864e5 ? relativeTime(a.publishedAt) : fmtDateShort(a.publishedAt)) : undefined}
                meta={a.category === "Urgent" ? <Badge tone="red">Urgent</Badge> : undefined}
                chevron={false}
              />
            ))}
          </ListCard>
        )}
      </div>
    </Screen>
  );
}
