import { useEffect, useState } from "react";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Hourglass, LocateFixed, LogIn, LogOut, MapPin, MapPinOff, ShieldAlert } from "lucide-react";
import { ApiError, apiPost } from "@/lib/api/client";
import type { AttendanceState, PunchResult } from "@/lib/api/types";
import { fmtDistance, fmtDuration, fmtTime } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { getInstallId } from "@/lib/install";
import { getCurrentLocation, LocationError, openLocationSettings, type NativeLocation } from "@/lib/native";
import { InfoRow } from "@/ui/extras";
import { Button, Notice, useToast } from "@/ui/kit";

type Phase = "idle" | "locating" | "punching";
type Problem = { message: string; settings?: boolean; tone?: "red" | "amber" };

const haptic = async (kind: "tap" | "ok" | "fail") => {
  try {
    if (kind === "tap") await Haptics.impact({ style: ImpactStyle.Medium });
    else await Haptics.notification({ type: kind === "ok" ? NotificationType.Success : NotificationType.Error });
  } catch {
    /* no haptics on this device/browser */
  }
};

function nearest(state: AttendanceState, loc: NativeLocation) {
  let best: { name: string; distance: number; radius: number } | null = null;
  for (const f of state.fences) {
    const d = distanceMeters(loc.latitude, loc.longitude, f.latitude, f.longitude);
    if (!best || d < best.distance) best = { name: f.name, distance: d, radius: f.radiusMeters };
  }
  return best;
}

const clock = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase();
const dayLabel = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/**
 * Attendance clock + Check In / Check Out (mockup #3). The phone only reports
 * where it is; the SERVER decides whether that is inside a work-site boundary
 * (and rejects spoofed GPS). The distance shown here is a courtesy preview so
 * the employee knows *before* tapping whether they're close enough.
 */
export function PunchCard({ state }: { state: AttendanceState }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [preview, setPreview] = useState<{ loc: NativeLocation; near: ReturnType<typeof nearest> } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const direction = state.nextDirection;
  const punchedIn = direction === "Out";
  const unrestricted = state.geofenceMode === "Off" || state.exempt || state.fences.length === 0;
  const worked = state.firstIn ? (state.lastOut && !punchedIn ? new Date(state.lastOut) : new Date(now)).getTime() - new Date(state.firstIn).getTime() : 0;
  const busy = phase !== "idle";

  const explain = (e: unknown): Problem => {
    if (e instanceof LocationError) return { message: e.message, settings: e.kind === "denied" || e.kind === "disabled" };
    if (e instanceof ApiError) return { message: e.friendly, tone: "red" };
    return { message: e instanceof Error ? e.message : "Couldn't complete the punch. Try again." };
  };

  const checkLocation = async () => {
    setProblem(null);
    setPhase("locating");
    try {
      const loc = await getCurrentLocation();
      setPreview({ loc, near: nearest(state, loc) });
    } catch (e) {
      setProblem(explain(e));
    } finally {
      setPhase("idle");
    }
  };

  const punch = async (which: "In" | "Out") => {
    if (busy || which !== direction) return;
    setProblem(null);
    void haptic("tap");
    setPhase("locating");
    try {
      const loc = await getCurrentLocation();
      setPreview({ loc, near: nearest(state, loc) });
      setPhase("punching");
      const res = await apiPost<PunchResult>("/attendance/punch", {
        direction: which,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracyMeters: loc.accuracyMeters,
        mockLocation: loc.isMock,
        installId: await getInstallId(),
      });
      void haptic("ok");
      toast.success(res.deduplicated ? "Already recorded a moment ago." : which === "In" ? "Checked in. Have a great day!" : "Checked out. See you tomorrow!");
      if (res.flags.includes("OUTSIDE_FENCE")) toast.info("Recorded, but you were outside the work site — HR will review.");
      await qc.invalidateQueries({ queryKey: ["bootstrap"] });
      await qc.invalidateQueries({ queryKey: ["attendance"] });
    } catch (e) {
      void haptic("fail");
      setProblem(explain(e));
    } finally {
      setPhase("idle");
    }
  };

  const pill = !state.firstIn ? { text: "Not checked in", cls: "bg-white/70 text-ink/70" } : punchedIn ? { text: "Checked In", cls: "bg-brand-100 text-brand-800" } : { text: "Checked Out", cls: "bg-white/80 text-ink/80" };

  const action = (which: "In" | "Out") => {
    const enabled = which === direction && !busy;
    const Icon = which === "In" ? LogIn : LogOut;
    return (
      <button
        onClick={() => void punch(which)}
        disabled={!enabled}
        aria-label={`Check ${which}`}
        className={`flex h-24 flex-col items-center justify-center gap-2 rounded-3xl text-[15px] font-semibold transition active:scale-[0.97] ${
          which === direction
            ? "bg-gradient-to-b from-[#7ba044] to-[#5f8232] text-white shadow-[0_8px_20px_rgba(107,143,58,0.4)] disabled:opacity-90"
            : "glass text-ink/55"
        }`}
      >
        <Icon size={26} className={busy && which === direction ? "animate-pulse" : ""} />
        {busy && which === direction ? (phase === "locating" ? "Finding you…" : "Recording…") : `Check ${which}`}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="mx-auto grid h-60 w-60 place-items-center rounded-full bg-gradient-to-b from-white/90 to-brand-50/70 p-3 shadow-[0_14px_40px_rgba(107,143,58,0.18)] ring-1 ring-white">
        <div className="glass grid h-full w-full place-items-center rounded-full text-center">
          <div>
            <p className="text-[14px] text-ink/70">Today, {dayLabel(now)}</p>
            <p className="my-1 text-[34px] font-bold leading-none tracking-tight text-ink">{clock(now)}</p>
            <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${pill.cls}`}>
              {state.firstIn && punchedIn && <CheckCircle2 size={15} className="text-brand-600" />}
              {pill.text}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {action("In")}
        {action("Out")}
      </div>

      <div className="glass divide-y divide-line/60 overflow-hidden rounded-[22px]">
        <InfoRow icon={<Clock size={17} />} label="In Time" value={state.firstIn ? fmtTime(state.firstIn) : "--"} />
        <InfoRow icon={<Clock size={17} />} label="Out Time" value={state.lastOut && !punchedIn ? fmtTime(state.lastOut) : "--"} />
        <InfoRow icon={<Hourglass size={17} />} label="Work Duration" value={state.firstIn ? fmtDuration(worked) : "--"} />
      </div>

      <div className="glass rounded-[22px] px-4 py-3 text-[13px]">
        {unrestricted ? (
          <div className="flex items-center gap-2 text-ink/80"><MapPinOff size={16} className="text-brand-600" /> You can check in from anywhere{state.exempt ? " (field role)" : ""}.</div>
        ) : preview?.near ? (
          <div className="flex items-start gap-2 text-ink/85">
            {preview.near.distance <= preview.near.radius + Math.min(preview.loc.accuracyMeters, 25) ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand-600" /> : <MapPin size={16} className="mt-0.5 shrink-0 text-amber-600" />}
            <span>
              {preview.near.distance <= preview.near.radius ? "You're at " : `${fmtDistance(preview.near.distance)} from `}
              <b>{preview.near.name}</b>
              {preview.near.distance <= preview.near.radius ? "" : ` — get within ${fmtDistance(preview.near.radius)} to check in`}
              <span className="text-muted"> · GPS ±{Math.round(preview.loc.accuracyMeters)} m</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-ink/80"><MapPin size={16} className="text-brand-600" /> {state.fences.length === 1 ? state.fences[0]!.name : `${state.fences.length} work sites`}</span>
            <button onClick={checkLocation} disabled={busy} className="flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-800">
              <LocateFixed size={13} /> Check location
            </button>
          </div>
        )}
      </div>

      {problem && (
        <div className="space-y-2">
          <Notice tone={problem.tone ?? "amber"} icon={<ShieldAlert size={16} />}>{problem.message}</Notice>
          {problem.settings && (
            <Button variant="secondary" size="sm" onClick={() => void openLocationSettings()}>
              Open settings
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
