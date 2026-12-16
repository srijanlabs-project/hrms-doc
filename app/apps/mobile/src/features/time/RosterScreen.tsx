import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CalendarClock, ChevronLeft, ChevronRight, Clock, Sunrise } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { todayIst } from "@/lib/format";
import { Badge, Button, Card, EmptyState, LoadingList, Notice, Screen, Segmented, SectionTitle, Skeleton, useToast } from "@/ui/kit";
import { useMyCalendar } from "./calendar-data";
import { MySwapCard, NoSwaps, shiftTimes, SwapRequestSheet, TeamSwapCard, type RosterDay, type Shift, type Swap, type SwapView } from "./roster-parts";
import { addDays, DecideSheet, fmtClock, fmtDayMonth, fmtHours, mondayOf, QueryError, useCaps, useColleagues, weekdayMon0, ymd, type DecideTarget } from "./time-shared";

type Tab = "shifts" | "swaps" | "team";

interface FlexAssignment {
  id: string;
  effectiveFrom: string;
  policy: { id: string; name: string; coreStartTime: string; coreEndTime: string; requiredDailyMinutes: number };
}
interface StandingShift { id: string; effectiveFrom: string; shift: Shift }
interface AdminEntry { id: string; date: string; shiftId: string; shift: { name: string } }

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** How far back / ahead the roster is loaded (also bounds the week stepper). */
const WEEKS_BACK = 4;
const WEEKS_AHEAD = 12;

export function RosterScreen() {
  const { me, isManager, isHr } = useCaps();
  const qc = useQueryClient();
  const toast = useToast();
  const today = todayIst();
  const thisMonday = mondayOf(today);
  const [tab, setTab] = useState<Tab>("shifts");
  const [weekStart, setWeekStart] = useState(thisMonday);
  const [swapDay, setSwapDay] = useState<RosterDay | null>(null);
  const [decide, setDecide] = useState<DecideTarget | null>(null);

  const from = addDays(thisMonday, -7 * WEEKS_BACK);
  const to = addDays(thisMonday, 7 * WEEKS_AHEAD + 6);
  const meId = me?.employee.id ?? "";

  const roster = useQuery({ queryKey: ["time", "roster", from, to], queryFn: () => apiGet<RosterDay[]>(`/workforce/roster/mine?from=${from}&to=${to}`), enabled: !!meId });
  const shifts = useQuery({ queryKey: ["time", "shifts"], queryFn: () => apiGet<Shift[]>("/workforce/shifts"), staleTime: 5 * 60_000 });
  const standing = useQuery({ queryKey: ["time", "shift-standing"], queryFn: () => apiGet<StandingShift | null>("/workforce/shifts/assignments/mine") });
  const flex = useQuery({ queryKey: ["time", "flex"], queryFn: () => apiGet<FlexAssignment | null>("/workforce/flex/mine"), staleTime: 5 * 60_000 });
  const swaps = useQuery({ queryKey: ["time", "swaps", "mine"], queryFn: () => apiGet<Swap[]>("/workforce/roster/swap-requests/mine"), enabled: !!meId });
  const team = useQuery({ queryKey: ["time", "swaps", "team"], queryFn: () => apiGet<Swap[]>("/workforce/roster/swap-requests/team"), enabled: isManager });
  const people = useColleagues(!!meId);
  // Optional: lets us show weekly offs / holidays instead of the standing shift on those days.
  const cal = useMyCalendar(!!meId);
  const calDays = useMemo(() => new Map((cal.data?.calendar?.days ?? []).map((d) => [ymd(d.date), d])), [cal.data]);
  // HR/admins can read every roster entry, which lets the team tab show the date of a report's shift. Best-effort.
  const adminEntries = useQuery({
    queryKey: ["time", "roster-admin", from, to],
    enabled: isManager && isHr,
    retry: false,
    queryFn: () => apiGet<AdminEntry[]>(`/workforce/roster/entries?from=${from}&to=${to}`),
  });

  const shiftById = useMemo(() => new Map((shifts.data ?? []).map((s) => [s.id, s])), [shifts.data]);
  const nameOf = useMemo(() => {
    const m = new Map((people.data ?? []).map((p) => [p.id, p.name]));
    return (id: string) => (id === meId ? "You" : m.get(id) ?? "A colleague");
  }, [people.data, meId]);
  const byDate = useMemo(() => new Map((roster.data ?? []).map((d) => [d.date, d])), [roster.data]);
  const byEntry = useMemo(() => new Map((roster.data ?? []).filter((d) => d.entryId).map((d) => [d.entryId!, d])), [roster.data]);
  const adminById = useMemo(() => new Map((adminEntries.data ?? []).map((e) => [e.id, e])), [adminEntries.data]);

  const toView = (s: Swap): SwapView => {
    const mineEntry = byEntry.get(s.rosterEntryId);
    const adm = adminById.get(s.rosterEntryId);
    return {
      swap: s,
      requester: nameOf(s.requestedByEmployeeId),
      counterpart: nameOf(s.counterpartEmployeeId),
      when: mineEntry ? mineEntry.date : adm ? ymd(adm.date) : null,
      shiftName: mineEntry?.shiftName ?? adm?.shift.name ?? null,
    };
  };

  const mySwaps = useMemo(() => [...(swaps.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [swaps.data]);
  const pendingMine = mySwaps.filter((s) => s.status === "Pending").length;
  const pendingByEntry = new Set(mySwaps.filter((s) => s.status === "Pending" && s.requestedByEmployeeId === meId).map((s) => s.rosterEntryId));
  const teamSwaps = team.data ?? [];

  const noneAssigned = (roster.data ?? []).every((d) => d.source === "Unassigned");
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const canPrev = weekStart > from;
  const canNext = addDays(weekStart, 7) <= to;
  const weekLabel = `${fmtDayMonth(weekDays[0]!)} – ${fmtDayMonth(weekDays[6]!)}`;
  const weekTitle = weekStart === thisMonday ? "This week" : weekStart === addDays(thisMonday, 7) ? "Next week" : weekStart === addDays(thisMonday, -7) ? "Last week" : "Week of " + fmtDayMonth(weekStart);

  const tabs = [
    { value: "shifts" as const, label: "My shifts" },
    { value: "swaps" as const, label: "Swaps", badge: pendingMine },
    ...(isManager ? [{ value: "team" as const, label: "Team", badge: teamSwaps.length }] : []),
  ];

  const onDecided = (t: DecideTarget) => {
    toast.success(`${t.decision === "approve" ? "Approved" : "Rejected"} · ${t.requesterName}'s swap`);
    setDecide(null);
    void qc.invalidateQueries({ queryKey: ["time", "swaps"] });
    void qc.invalidateQueries({ queryKey: ["time", "roster"] });
    void qc.invalidateQueries({ queryKey: ["bootstrap"] });
  };

  const standingShift = standing.data?.shift;

  return (
    <Screen title="My shifts & roster" back>
      <Segmented<Tab> value={tab} onChange={setTab} options={tabs} />

      {tab === "shifts" && (
        <>
          {/* Standing shift + flexible hours */}
          {standing.isLoading || flex.isLoading ? (
            <Skeleton className="h-24" />
          ) : (
            (standingShift || flex.data) && (
              <Card className="space-y-3">
                {standingShift && (
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">
                      <Sunrise size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium text-muted">Standing shift</p>
                      <p className="truncate text-[15px] font-semibold">{standingShift.name}</p>
                      <p className="text-[13px] text-muted">
                        {shiftTimes(standingShift)} · {fmtHours(standingShift.plannedMinutes / 60)}
                      </p>
                    </div>
                  </div>
                )}
                {flex.data && (
                  <div className={`flex items-center gap-3 ${standingShift ? "border-t border-line/70 pt-3" : ""}`}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">
                      <Clock size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium text-muted">Flexible hours</p>
                      <p className="truncate text-[15px] font-semibold">{flex.data.policy.name}</p>
                      <p className="text-[13px] text-muted">
                        Be present {fmtClock(flex.data.policy.coreStartTime)} – {fmtClock(flex.data.policy.coreEndTime)} · {fmtHours(flex.data.policy.requiredDailyMinutes / 60)} a day
                      </p>
                    </div>
                  </div>
                )}
              </Card>
            )
          )}

          {/* week stepper */}
          <div className="glass flex items-center justify-between rounded-full p-1">
            <button aria-label="Previous week" disabled={!canPrev} onClick={() => setWeekStart(addDays(weekStart, -7))} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70 disabled:opacity-30">
              <ChevronLeft size={22} />
            </button>
            <button onClick={() => setWeekStart(thisMonday)} className="min-h-11 px-3 text-center" aria-label="Jump to this week">
              <span className="block text-[14px] font-semibold leading-tight">{weekTitle}</span>
              <span className="block text-[12px] leading-tight text-muted">{weekLabel}</span>
            </button>
            <button aria-label="Next week" disabled={!canNext} onClick={() => setWeekStart(addDays(weekStart, 7))} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70 disabled:opacity-30">
              <ChevronRight size={22} />
            </button>
          </div>

          {roster.isLoading || shifts.isLoading ? (
            <LoadingList rows={7} />
          ) : roster.isError ? (
            <QueryError error={roster.error} onRetry={() => void roster.refetch()} />
          ) : (
            <>
              {noneAssigned && <EmptyState icon={<CalendarClock size={26} />} title="No shifts assigned yet" hint="When HR assigns you a shift or publishes a roster, it will appear here." />}
              <div className="space-y-2">
                {weekDays.map((date) => {
                  const d = byDate.get(date);
                  if (!d || noneAssigned) return null;
                  const shift = d.shiftId ? shiftById.get(d.shiftId) : undefined;
                  const isToday = date === today;
                  const calDay = calDays.get(date);
                  // A standing shift is not date-aware; the work calendar says whether the day is actually off. An explicit roster entry always wins.
                  const dayOff = d.source === "Default" && !!calDay && calDay.dayType !== "Working" ? calDay : null;
                  const off = d.source === "Unassigned" || !!dayOff;
                  const canSwap = !dayOff && !!d.entryId && d.status === "Published" && date >= today;
                  const swapPending = !!d.entryId && pendingByEntry.has(d.entryId);
                  return (
                    <div key={date} className={`glass flex items-center gap-3 rounded-[20px] p-3 ${isToday ? "ring-2 ring-brand-600/70" : ""} ${off ? "opacity-70" : ""}`}>
                      <div className={`grid h-14 w-12 shrink-0 place-items-center rounded-2xl text-center leading-none ${isToday ? "bg-brand-600 text-white" : "bg-brand-100/70 text-brand-800"}`}>
                        <span className="text-[11px] font-semibold uppercase">{DOW[weekdayMon0(date)]}</span>
                        <span className="-mt-2 text-[19px] font-bold tabular-nums">{Number(date.slice(8))}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        {off ? (
                          <p className="text-[14px] text-muted">{dayOff ? dayOff.label || (dayOff.dayType === "Weekend" ? "Weekly off" : dayOff.dayType) : "No shift assigned"}</p>
                        ) : (
                          <>
                            <p className="truncate text-[15px] font-semibold">{d.shiftName}</p>
                            <p className="truncate text-[13px] text-muted">{shiftTimes(shift) || (d.source === "Default" ? "Standing shift" : "")}</p>
                          </>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {isToday && <Badge tone="green">Today</Badge>}
                          {dayOff && <Badge tone={dayOff.dayType === "Holiday" ? "green" : dayOff.dayType === "Shutdown" ? "amber" : "gray"}>{dayOff.dayType === "Weekend" ? "Day off" : dayOff.dayType}</Badge>}
                          {d.source === "Roster" && d.status !== "Published" && <Badge tone="gray">{d.status}</Badge>}
                          {d.source === "Roster" && d.status === "Published" && <Badge tone="blue">Rostered</Badge>}
                          {swapPending && <Badge tone="amber">Swap pending</Badge>}
                        </div>
                      </div>
                      {canSwap && !swapPending && (
                        <Button variant="secondary" size="sm" className="h-11 shrink-0" onClick={() => setSwapDay(d)} aria-label={`Request swap for ${date}`}>
                          <ArrowLeftRight size={15} /> Swap
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {tab === "swaps" && (
        <>
          {swaps.isLoading ? (
            <LoadingList rows={3} />
          ) : swaps.isError ? (
            <QueryError error={swaps.error} onRetry={() => void swaps.refetch()} />
          ) : mySwaps.length === 0 ? (
            <NoSwaps />
          ) : (
            mySwaps.map((s) => <MySwapCard key={s.id} v={toView(s)} meId={meId} />)
          )}
        </>
      )}

      {tab === "team" && isManager && (
        <>
          <SectionTitle>Swaps waiting for you</SectionTitle>
          {team.isLoading ? (
            <LoadingList rows={3} />
          ) : team.isError ? (
            <QueryError error={team.error} onRetry={() => void team.refetch()} />
          ) : teamSwaps.length === 0 ? (
            <NoSwaps team />
          ) : (
            <>
              {teamSwaps.map((s) => (
                <TeamSwapCard key={s.id} v={toView(s)} onDecide={setDecide} />
              ))}
              {!isHr && <Notice>Approving moves the shift to the colleague the requester named.</Notice>}
            </>
          )}
        </>
      )}

      <SwapRequestSheet day={swapDay} shift={swapDay?.shiftId ? shiftById.get(swapDay.shiftId) : undefined} meId={meId} colleagues={people.data} onClose={() => setSwapDay(null)} />
      <DecideSheet target={decide} onClose={() => setDecide(null)} onDone={onDecided} />
    </Screen>
  );
}
