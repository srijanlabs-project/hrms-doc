import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Fingerprint, LogIn, LogOut, ScanLine, Smartphone } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import type { AttendanceDay, AttendanceState } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, fmtTime, todayIst } from "@/lib/format";
import { Badge, Card, EmptyState, ListCard, ListRow, Screen, SectionTitle, Skeleton } from "@/ui/kit";
import { PunchCard } from "./PunchCard";
import { QrScanSheet } from "./QrScanSheet";

const TONE: Record<string, string> = {
  Present: "bg-emerald-500 text-white",
  HalfDay: "bg-amber-400 text-white",
  Absent: "bg-red-500 text-white",
};
const SOURCE_ICON: Record<string, JSX.Element> = { Mobile: <Smartphone size={16} />, Biometric: <Fingerprint size={16} />, QR: <ScanLine size={16} /> };

export function AttendanceScreen() {
  const { me } = useAuth();
  const [cursor, setCursor] = useState(() => {
    const t = todayIst();
    return { y: +t.slice(0, 4), m: +t.slice(5, 7) - 1 };
  });
  const [selected, setSelected] = useState(todayIst());
  const [scanning, setScanning] = useState(false);

  const range = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const last = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
    return { from: `${cursor.y}-${pad(cursor.m + 1)}-01`, to: `${cursor.y}-${pad(cursor.m + 1)}-${pad(last)}`, last };
  }, [cursor]);

  const days = useQuery({ queryKey: ["attendance", "month", range.from], queryFn: () => apiGet<AttendanceDay[]>(`/attendance/my?from=${range.from}&to=${range.to}`) });
  const day = useQuery({ queryKey: ["attendance", "day", selected], queryFn: () => apiGet<AttendanceState>(`/attendance/punch/state?date=${selected}`) });

  const byDate = useMemo(() => new Map((days.data ?? []).map((d) => [d.date.slice(0, 10), d])), [days.data]);
  const counts = useMemo(() => {
    const c = { Present: 0, HalfDay: 0, Absent: 0 };
    (days.data ?? []).forEach((d) => d.status in c && (c[d.status as keyof typeof c] += 1));
    return c;
  }, [days.data]);

  const firstWeekday = new Date(Date.UTC(cursor.y, cursor.m, 1)).getUTCDay();
  const monthLabel = new Date(Date.UTC(cursor.y, cursor.m, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const shift = (delta: number) => setCursor((c) => { const d = new Date(Date.UTC(c.y, c.m + delta, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const today = todayIst();

  return (
    <Screen title="Attendance">
      {me && <PunchCard state={me.attendance} />}

      <button onClick={() => setScanning(true)} className="glass flex w-full items-center gap-3 rounded-[22px] p-3.5 text-left active:bg-white/90">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-100/70 text-brand-700"><ScanLine size={22} /></span>
        <span className="flex-1"><span className="block text-[15px] font-semibold">Scan office QR</span><span className="block text-[13px] text-muted">Check in at a kiosk or site gate</span></span>
        <ChevronRight size={18} className="text-slate-300" />
      </button>
      <QrScanSheet open={scanning} onClose={() => setScanning(false)} />

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <button aria-label="Previous month" onClick={() => shift(-1)} className="grid h-9 w-9 place-items-center rounded-full active:bg-slate-100"><ChevronLeft size={20} /></button>
          <p className="text-[15px] font-semibold">{monthLabel}</p>
          <button aria-label="Next month" onClick={() => shift(1)} className="grid h-9 w-9 place-items-center rounded-full active:bg-slate-100"><ChevronRight size={20} /></button>
        </div>
        <div className="mb-3 flex gap-2">
          <Badge tone="green">{counts.Present} present</Badge>
          <Badge tone="amber">{counts.HalfDay} half day</Badge>
          <Badge tone="red">{counts.Absent} absent</Badge>
        </div>
        <div className="grid grid-cols-7 gap-y-1.5 text-center text-[11px] font-semibold text-muted">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        {days.isLoading ? (
          <Skeleton className="mt-2 h-48" />
        ) : (
          <div className="mt-1 grid grid-cols-7 gap-y-1.5">
            {Array.from({ length: firstWeekday }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: range.last }, (_, i) => {
              const dateStr = `${range.from.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
              const rec = byDate.get(dateStr);
              const isSel = dateStr === selected;
              return (
                <button key={dateStr} onClick={() => setSelected(dateStr)} className="mx-auto grid h-10 w-10 place-items-center">
                  <span className={`grid h-9 w-9 place-items-center rounded-full text-[13px] font-medium transition ${rec ? TONE[rec.status] ?? "bg-slate-200" : "text-ink"} ${dateStr === today && !rec ? "ring-2 ring-brand-500" : ""} ${isSel ? "outline outline-[3px] outline-offset-1 outline-brand-300" : ""}`}>
                    {i + 1}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <SectionTitle>{selected === today ? "Today's punches" : fmtDate(selected)}</SectionTitle>
      {day.isLoading ? (
        <Skeleton className="h-20" />
      ) : (day.data?.punches ?? []).length === 0 ? (
        <Card><EmptyState title="No punches" hint={byDate.get(selected) ? `Marked ${byDate.get(selected)!.status}${byDate.get(selected)!.checkInTime ? ` · ${byDate.get(selected)!.checkInTime}–${byDate.get(selected)!.checkOutTime ?? "…"}` : ""}.` : "Nothing recorded for this day."} /></Card>
      ) : (
        <ListCard>
          {day.data!.punches.map((p) => (
            <ListRow
              key={p.id}
              icon={p.direction === "In" ? <LogIn size={18} /> : <LogOut size={18} />}
              title={`${p.direction === "In" ? "Punched in" : "Punched out"} · ${fmtTime(p.punchedAt)}`}
              subtitle={<span className="inline-flex items-center gap-1">{SOURCE_ICON[p.source]} {p.source}{p.flags.includes("OUTSIDE_FENCE") ? " · outside site" : p.withinFence ? " · at site" : ""}</span>}
              meta={p.flags.length > 0 ? <Badge tone="amber">Flagged</Badge> : undefined}
              chevron={false}
            />
          ))}
        </ListCard>
      )}
    </Screen>
  );
}
