import { Preferences } from "@capacitor/preferences";
import { apiGet } from "@/lib/api/client";
import type { Bootstrap } from "@/lib/api/types";
import { todayIst } from "@/lib/format";
import { cancelReminder, isNative, scheduleReminder } from "@/lib/native";
import { resolveCalendar, type WorkCalendar } from "@/features/time/calendar-data";

const KEY = "staffsy.pref.punchReminder";
const GRACE_MS = 30 * 60_000;

export async function getReminderEnabled(): Promise<boolean> {
  return (await Preferences.get({ key: KEY })).value === "1";
}

export async function setReminderEnabled(on: boolean): Promise<void> {
  await Preferences.set({ key: KEY, value: on ? "1" : "0" });
  if (!on) await cancelReminder();
}

interface RosterDay { date: string; shiftId: string | null; status: string }
interface Shift { id: string; startTime: string }

/** Memo of today's shift start (epoch ms, or null = no working shift today) so the foreground refresh costs nothing. */
let memo: { day: string; startMs: number | null } | null = null;

async function todaysShiftStart(day: string): Promise<number | null> {
  if (memo?.day === day) return memo.startMs;
  let startMs: number | null = null;
  try {
    const [roster, shifts] = await Promise.all([apiGet<RosterDay[]>(`/workforce/roster/mine?from=${day}&to=${day}`), apiGet<Shift[]>("/workforce/shifts")]);
    const today = roster.find((r) => r.date.slice(0, 10) === day);
    const shift = today?.shiftId ? shifts.find((s) => s.id === today.shiftId) : undefined;
    if (shift && today?.status !== "Cancelled") {
      // The default (standing) shift is not date-aware: the work calendar decides weekly offs / holidays.
      let working = true;
      try {
        const [cals, assignments] = await Promise.all([apiGet<WorkCalendar[]>("/org/work-calendars"), apiGet<never[]>("/org/work-calendars/assignments")]);
        const { calendar } = resolveCalendar(cals, assignments, { departmentId: null, state: null });
        const entry = calendar?.days.find((d) => d.date.slice(0, 10) === day);
        if (entry) working = entry.dayType === "Working";
        else if (!calendar) working = ![0, 6].includes(new Date(`${day}T00:00:00+05:30`).getDay());
      } catch {
        /* calendar unavailable — keep the shift */
      }
      if (working) startMs = Date.parse(`${day}T${shift.startTime}:00+05:30`);
    }
  } catch {
    return null;
  }
  memo = { day, startMs: Number.isNaN(startMs ?? 0) ? null : startMs };
  return memo.startMs;
}

/**
 * Schedules (or cancels) the OS-level "forgot to punch?" reminder for shift start + 30 min. Called whenever the
 * bootstrap refreshes (open / resume / after a punch). The native worker re-checks for a punch before notifying.
 */
export async function refreshPunchReminder(me: Bootstrap): Promise<void> {
  if (!isNative()) return;
  if (!(await getReminderEnabled())) return;
  if (me.attendance.firstIn) {
    await cancelReminder();
    return;
  }
  const startMs = await todaysShiftStart(todayIst());
  if (startMs === null) {
    await cancelReminder();
    return;
  }
  const at = startMs + GRACE_MS;
  if (at <= Date.now()) return; // window already passed — the person is in the app, no need to nag
  await scheduleReminder(at, "Forgot to punch in?", "Your shift started 30 minutes ago and there's no punch yet.");
}
