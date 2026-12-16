import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Baby, CalendarDays, CalendarPlus, HeartPulse, Palmtree, Plane, Repeat } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { relativeTime, todayIst } from "@/lib/format";
import { Avatar, Button, Card, EmptyState, ErrorState, ListCard, ListRow, Notice, Screen, SectionTitle, Skeleton, StatusBadge } from "@/ui/kit";
import { Donut } from "@/ui/extras";
import { ApplyLeaveSheet } from "./ApplyLeaveSheet";
import { LeaveDetailSheet } from "./LeaveDetailSheet";
import { accentFor, addDays, entitlementName, fmtDays, fmtRange, HALF_LABEL, type LeaveBalance, type LeaveRequest, type TeamCalendar } from "./leave-utils";

const errMsg = (e: unknown) => (e as { friendly?: string; message?: string } | null)?.friendly ?? (e as Error | null)?.message ?? "Please try again.";
const PAGE = 8;

const TYPE_ICON: Record<string, React.ReactNode> = {
  Annual: <Palmtree size={18} />,
  Casual: <CalendarDays size={18} />,
  Sick: <HeartPulse size={18} />,
  "Comp Off": <Repeat size={18} />,
  Maternity: <Baby size={18} />,
  Paternity: <Baby size={18} />,
};

const C_AVAILABLE = "#6b8f3a";
const C_APPROVED = "#a9c76e";
const C_USED = "#c4cbb2";

function Legend({ color, label, days }: { color: string; label: string; days: number }) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      <span className="text-ink/75">{label}</span>
      <span className="ml-auto font-semibold">{fmtDays(days)}</span>
    </div>
  );
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Mockup #5: donut + legend, then the "Leave Entitlement" list. "Approved" = approved leave still ahead of today, "Used" = approved leave already taken. */
function BalanceOverview({ balances, requests }: { balances: LeaveBalance[]; requests: LeaveRequest[] }) {
  const today = todayIst();
  const year = today.slice(0, 4);
  const available = r1(balances.reduce((n, b) => n + b.available, 0));
  const consumed = balances.reduce((n, b) => n + b.consumed, 0);
  const upcoming = Math.min(
    consumed,
    requests.filter((r) => r.status === "Approved" && r.startDate.slice(0, 4) === year && r.endDate.slice(0, 10) >= today).reduce((n, r) => n + r.days - r.lwpDays, 0),
  );
  const approved = r1(upcoming);
  const used = r1(Math.max(0, consumed - upcoming));
  const pendingDays = r1(requests.filter((r) => r.status === "Pending").reduce((n, r) => n + r.days, 0));

  return (
    <>
      <Card>
        <div className="flex items-center gap-4">
          <Donut
            size={128}
            stroke={13}
            segments={[
              { value: used, color: C_USED },
              { value: approved, color: C_APPROVED },
              { value: available, color: C_AVAILABLE },
            ]}
          >
            <div>
              <p className="text-[32px] font-bold leading-none tracking-tight">{available}</p>
              <p className="mt-1 text-[11px] text-muted">Days Available</p>
            </div>
          </Donut>
          <div className="min-w-0 flex-1 space-y-2.5">
            <Legend color={C_USED} label="Used" days={used} />
            <Legend color={C_APPROVED} label="Approved" days={approved} />
            <Legend color={C_AVAILABLE} label="Available" days={available} />
          </div>
        </div>
        {pendingDays > 0 && <p className="mt-3 rounded-xl bg-[#fcebc8]/60 px-3 py-2 text-[12px] text-[#7a4f0a]">{fmtDays(pendingDays)} awaiting approval</p>}
      </Card>

      <SectionTitle>Leave Entitlement</SectionTitle>
      <ListCard>
        {balances.map((b) => (
          <ListRow
            key={b.leaveType}
            icon={TYPE_ICON[b.leaveType] ?? <CalendarDays size={18} />}
            title={entitlementName(b)}
            subtitle={`of ${r1(Math.max(0, b.prorated + b.ledgerNet))} this year`}
            meta={<span className="text-[15px] font-semibold">{fmtDays(b.available)}</span>}
          />
        ))}
      </ListCard>
    </>
  );
}

function WhosOut() {
  const from = todayIst();
  const to = addDays(from, 14);
  const q = useQuery({
    queryKey: ["leave", "team-calendar", from, to],
    queryFn: () => apiGet<TeamCalendar>(`/leave/requests/team-calendar?from=${from}&to=${to}`),
    staleTime: 60_000,
  });

  return (
    <>
      <SectionTitle>Who's out · next 14 days</SectionTitle>
      {q.isLoading ? (
        <Skeleton className="h-20" />
      ) : q.isError ? (
        <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.entries.length === 0 ? (
        <Card>
          <div className="flex items-center gap-3 text-[13px] text-muted">
            <Plane size={18} className="shrink-0 text-brand-600" />
            Nobody on your team has approved leave in the next two weeks.
          </div>
        </Card>
      ) : (
        <>
          {q.data.overlaps.length > 0 && (
            <Notice tone="amber" icon={<AlertTriangle size={16} />}>
              {q.data.overlaps.slice(0, 3).map((o, i) => (
                <p key={i}>
                  {o.firstEmployeeName} &amp; {o.secondEmployeeName} overlap {fmtRange(o.overlapStart, o.overlapEnd)}
                </p>
              ))}
              {q.data.overlaps.length > 3 && <p>+{q.data.overlaps.length - 3} more overlaps</p>}
            </Notice>
          )}
          <ListCard>
            {q.data.entries.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={e.employeeName} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{e.employeeName}</p>
                  <p className="truncate text-[13px] text-muted">{fmtRange(e.startDate, e.endDate)}</p>
                </div>
                <div className="text-right">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${accentFor(e.leaveType).chip}`}>{e.leaveType}</span>
                  <p className="mt-0.5 text-[11px] text-muted">{fmtDays(e.days)}</p>
                </div>
              </div>
            ))}
          </ListCard>
        </>
      )}
    </>
  );
}

export function LeaveScreen() {
  const { me } = useAuth();
  const [params, setParams] = useSearchParams();
  const [applyOpen, setApplyOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  // Home's "Apply leave" shortcut links here with ?apply=1 — open the form straight away, then tidy the URL.
  useEffect(() => {
    if (params.get("apply")) {
      setApplyOpen(true);
      const next = new URLSearchParams(params);
      next.delete("apply");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);

  const balances = useQuery({ queryKey: ["leave", "balances"], queryFn: () => apiGet<LeaveBalance[]>("/leave/balances"), staleTime: 30_000 });
  const mine = useQuery({ queryKey: ["leave", "my"], queryFn: () => apiGet<LeaveRequest[]>("/leave/requests/my"), staleTime: 15_000 });

  const requests = [...(mine.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selected = requests.find((r) => r.id === selectedId) ?? null;
  const showTeam = !!me && (me.capabilities.isManager || me.capabilities.isHr);

  return (
    <Screen title="Leave">
      {/* balances */}
      {balances.isLoading ? (
        <>
          <Skeleton className="h-40" />
          <Skeleton className="h-48" />
        </>
      ) : balances.isError ? (
        <ErrorState message={errMsg(balances.error)} onRetry={() => balances.refetch()} />
      ) : (balances.data ?? []).length === 0 ? (
        <Card>
          <p className="text-center text-[13px] text-muted">No leave policies are set up for you yet.</p>
        </Card>
      ) : (
        <BalanceOverview balances={balances.data ?? []} requests={mine.data ?? []} />
      )}

      <Button block onClick={() => setApplyOpen(true)}>
        <CalendarPlus size={20} />
        Apply Leave
      </Button>

      {showTeam && <WhosOut />}

      {/* my requests */}
      <SectionTitle>My requests</SectionTitle>
      {mine.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[68px]" />
          ))}
        </div>
      ) : mine.isError ? (
        <ErrorState message={errMsg(mine.error)} onRetry={() => mine.refetch()} />
      ) : requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays size={26} />}
            title="No leave requests yet"
            hint="Plan a break — your requests and their status will show up here."
            action={
              <Button size="sm" variant="secondary" onClick={() => setApplyOpen(true)}>
                Apply Leave
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <ListCard>
            {requests.slice(0, shown).map((r) => (
              <ListRow
                key={r.id}
                icon={<CalendarDays size={18} />}
                title={`${r.leaveType} · ${fmtDays(r.days)}${r.halfDayPortion ? ` (${HALF_LABEL[r.halfDayPortion].toLowerCase()})` : ""}`}
                subtitle={`${fmtRange(r.startDate, r.endDate)} · ${relativeTime(r.createdAt)}`}
                meta={<StatusBadge status={r.status} />}
                onClick={() => setSelectedId(r.id)}
                chevron={false}
              />
            ))}
          </ListCard>
          {requests.length > shown && (
            <Button block variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
              Show more ({requests.length - shown} older)
            </Button>
          )}
        </>
      )}

      <ApplyLeaveSheet open={applyOpen} onClose={() => setApplyOpen(false)} balances={balances.data ?? []} />
      <LeaveDetailSheet request={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}
