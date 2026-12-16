import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, PartyPopper } from "lucide-react";
import { todayIst } from "@/lib/format";
import { Badge, Card, EmptyState, ListCard, ListRow, LoadingList, Notice, Screen, SectionTitle, Skeleton } from "@/ui/kit";
import { useMyCalendar, type DayType } from "./calendar-data";
import { fmtDayLong, fmtFull, QueryError, relativeDay, weekdayMon0, ymd } from "./time-shared";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const TYPE_STYLE: Record<DayType, string> = {
  Holiday: "bg-brand-600 text-white font-semibold",
  Shutdown: "bg-[#f0b955] text-[#5a3a05] font-semibold",
  Weekend: "bg-slate-200/70 text-muted",
  Working: "",
};

export function HolidaysScreen() {
  const q = useMyCalendar();
  const today = todayIst();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState<string | null>(null);

  const days = useMemo(() => new Map((q.data?.calendar?.days ?? []).map((d) => [ymd(d.date), d])), [q.data]);
  const upcoming = useMemo(
    () =>
      (q.data?.calendar?.days ?? [])
        .filter((d) => (d.dayType === "Holiday" || d.dayType === "Shutdown") && ymd(d.date) >= today)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [q.data, today],
  );
  const [showAll, setShowAll] = useState(false);

  const move = (delta: number) => {
    setSelected(null);
    setCursor(({ y, m }) => {
      const t = y * 12 + m + delta;
      return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });
  };

  const first = `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}-01`;
  const dim = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
  const lead = weekdayMon0(first);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);

  const monthHolidays = [...days.values()].filter((d) => ymd(d.date).startsWith(first.slice(0, 7)) && (d.dayType === "Holiday" || d.dayType === "Shutdown")).length;
  const sel = selected ? days.get(selected) : undefined;
  const calendar = q.data?.calendar ?? null;

  return (
    <Screen title="Holiday calendar" back subtitle={calendar ? calendar.name : undefined}>
      {q.isLoading ? (
        <>
          <Skeleton className="h-80" />
          <LoadingList rows={3} />
        </>
      ) : q.isError ? (
        <QueryError error={q.error} onRetry={() => void q.refetch()} />
      ) : !calendar ? (
        <EmptyState icon={<CalendarDays size={26} />} title="No holiday calendar yet" hint="Your company hasn't published a work calendar. Holidays will show up here as soon as HR publishes one." />
      ) : (
        <>
          {q.data!.how === "fallback" && <Notice>No calendar is specifically assigned to you, so this is the company's published calendar.</Notice>}

          <Card className="!p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <button aria-label="Previous month" onClick={() => move(-1)} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70">
                <ChevronLeft size={22} />
              </button>
              <div className="text-center">
                <p className="text-[16px] font-semibold">
                  {MONTHS[cursor.m]} {cursor.y}
                </p>
                <p className="text-[12px] text-muted">{monthHolidays === 0 ? "No holidays this month" : `${monthHolidays} ${monthHolidays === 1 ? "holiday" : "holidays"}`}</p>
              </div>
              <button aria-label="Next month" onClick={() => move(1)} className="grid h-11 w-11 place-items-center rounded-full text-ink active:bg-brand-100/70">
                <ChevronRight size={22} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-y-1.5 text-center" role="grid" aria-label={`${MONTHS[cursor.m]} ${cursor.y}`}>
              {WEEKDAYS.map((w, i) => (
                <div key={i} className="pb-1 text-[11px] font-semibold uppercase text-muted">
                  {w}
                </div>
              ))}
              {cells.map((c, i) => {
                if (!c) return <div key={i} />;
                const d = days.get(c);
                const type: DayType = d?.dayType ?? "Working";
                const isToday = c === today;
                const isSel = c === selected;
                const label = d?.label ? `, ${d.label}` : "";
                return (
                  <div key={i} className="flex justify-center">
                    <button
                      onClick={() => setSelected(isSel ? null : c)}
                      aria-label={`${fmtFull(c)}${d && type !== "Working" ? `, ${type}${label}` : ""}`}
                      aria-pressed={isSel}
                      className={`grid h-10 w-10 place-items-center rounded-full text-[14px] tabular-nums transition ${TYPE_STYLE[type]} ${isToday ? "ring-2 ring-ink/70 ring-offset-1 ring-offset-white" : ""} ${isSel ? "scale-110 shadow-md" : ""}`}
                    >
                      {Number(c.slice(8))}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
              <Legend swatch="bg-brand-600" label="Holiday" />
              <Legend swatch="bg-slate-300" label="Weekly off" />
              <Legend swatch="bg-[#f0b955]" label="Shutdown" />
              <Legend swatch="ring-2 ring-ink/70" label="Today" />
            </div>
          </Card>

          {selected && (
            <Card className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-muted">{fmtFull(selected)}</p>
                <p className="truncate text-[15px] font-semibold">{sel && sel.dayType !== "Working" ? sel.label || (sel.dayType === "Weekend" ? "Weekly off" : sel.dayType) : "Working day"}</p>
              </div>
              {sel && sel.dayType !== "Working" && <Badge tone={sel.dayType === "Holiday" ? "green" : sel.dayType === "Shutdown" ? "amber" : "gray"}>{sel.dayType === "Weekend" ? "Weekly off" : sel.dayType}</Badge>}
            </Card>
          )}

          <SectionTitle>Upcoming holidays</SectionTitle>
          {upcoming.length === 0 ? (
            <Card>
              <EmptyState icon={<PartyPopper size={26} />} title="No upcoming holidays" hint="There are no more holidays on your calendar. Check back after the new year's list is published." />
            </Card>
          ) : (
            <>
              <ListCard>
                {(showAll ? upcoming : upcoming.slice(0, 6)).map((d) => {
                  const date = ymd(d.date);
                  return (
                    <ListRow
                      key={d.id}
                      icon={<PartyPopper size={18} />}
                      title={d.label || (d.dayType === "Shutdown" ? "Company shutdown" : "Holiday")}
                      subtitle={`${fmtDayLong(date)}${date.slice(0, 4) !== today.slice(0, 4) ? ` ${date.slice(0, 4)}` : ""}`}
                      meta={<Badge tone={date === today ? "green" : d.dayType === "Shutdown" ? "amber" : "gray"}>{relativeDay(date, today)}</Badge>}
                      onClick={() => {
                        setSelected(date);
                        setCursor({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) - 1 });
                      }}
                      chevron={false}
                    />
                  );
                })}
              </ListCard>
              {upcoming.length > 6 && (
                <button onClick={() => setShowAll((v) => !v)} className="mx-auto block h-11 px-4 text-[14px] font-semibold text-brand-700 underline underline-offset-4">
                  {showAll ? "Show fewer" : `Show all ${upcoming.length} upcoming`}
                </button>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-full ${swatch}`} />
      {label}
    </span>
  );
}
