import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import { BellRing, Fingerprint, MapPin, ShieldCheck, Smartphone, EyeOff, Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { getApiBase } from "@/lib/api/base";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, relativeTime } from "@/lib/format";
import { getAppLockEnabled, setAppLockEnabled } from "@/lib/lock/AppLock";
import { authenticateUser, getSecureScreen, isNative, lockAvailable, setSecureScreen } from "@/lib/native";
import { getReminderEnabled, refreshPunchReminder, setReminderEnabled } from "@/lib/reminder";
import { Card, ListCard, ListRow, Notice, Screen, SectionTitle, Switch, useToast } from "@/ui/kit";

interface Device { id: string; deviceName: string | null; platform: string; appVersion: string | null; lastSeenAt: string }

function SwitchRow({ icon, title, hint, checked, onChange, disabled }: { icon: React.ReactNode; title: string; hint: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-100/70 text-brand-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium leading-snug">{title}</p>
        <p className="text-[12px] leading-snug text-muted">{hint}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}

/** Privacy & security switches that live on the phone itself. */
function DeviceSecurity() {
  const toast = useToast();
  const [secure, setSecure] = useState(false);
  const [lock, setLock] = useState(false);
  const [lockOk, setLockOk] = useState(true);
  const [reminder, setReminder] = useState(false);
  const { me } = useAuth();
  const native = isNative();

  useEffect(() => {
    void getSecureScreen().then(setSecure);
    void getAppLockEnabled().then(setLock);
    void lockAvailable().then(setLockOk);
    void getReminderEnabled().then(setReminder);
  }, []);

  if (!native) return <Notice>Screen privacy, app lock and reminders are available in the Android app.</Notice>;

  return (
    <ListCard>
      <SwitchRow icon={<EyeOff size={19} />} title="Hide app content in recent apps / block screenshots" hint="Prevents screenshots and blanks the preview in the recent-apps list." checked={secure} onChange={(v) => { setSecure(v); void setSecureScreen(v); }} />
      <SwitchRow
        icon={<Fingerprint size={19} />}
        title="Lock app with fingerprint / device PIN"
        hint={lockOk ? "Asked on opening the app and after 1 minute away." : "Set a screen lock (PIN, pattern or fingerprint) in your phone settings first."}
        checked={lock}
        disabled={!lockOk && !lock}
        onChange={async (v) => {
          if (v) {
            const r = await authenticateUser();
            if (!r.success || r.unavailable) {
              toast.error(r.unavailable ? "Your phone has no screen lock set up." : "Couldn't confirm it's you.");
              return;
            }
          }
          setLock(v);
          await setAppLockEnabled(v);
        }}
      />
      <SwitchRow
        icon={<BellRing size={19} />}
        title="Forgot-to-punch reminder"
        hint="A notification 30 minutes after your shift starts if you haven't punched in."
        checked={reminder}
        onChange={async (v) => {
          setReminder(v);
          await setReminderEnabled(v);
          if (v && me) void refreshPunchReminder(me);
        }}
      />
    </ListCard>
  );
}

export function SettingsScreen() {
  const { me } = useAuth();
  const nav = useNavigate();
  const devices = useQuery({ queryKey: ["devices"], queryFn: () => apiGet<Device[]>("/mobile/devices") });
  const mode = me?.attendance.geofenceMode;

  return (
    <Screen title="Settings" back>
      <SectionTitle>How punching works</SectionTitle>
      <Card className="space-y-2.5 text-[14px] leading-relaxed">
        <p className="flex gap-2.5"><MapPin size={18} className="mt-0.5 shrink-0 text-brand-600" /> You can punch in and out from inside your company's work site. Your phone sends its GPS position; the server checks it against the site boundary.</p>
        <p className="flex gap-2.5"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand-600" /> Fake-GPS apps are detected and blocked, and low-accuracy fixes are refused — move to an open area if that happens.</p>
        {mode && <Notice>Your company's policy: <b>{mode === "Enforce" ? "punches outside the site are blocked" : mode === "Warn" ? "outside-site punches are recorded and flagged for HR" : "location isn't checked"}</b>.</Notice>}
      </Card>

      <SectionTitle>Privacy & security</SectionTitle>
      <DeviceSecurity />

      <SectionTitle>Notifications</SectionTitle>
      <ListCard>
        <ListRow icon={<Bell size={18} />} title="Notification preferences" subtitle="Choose which updates you get" onClick={() => nav("/notification-preferences")} />
      </ListCard>

      <SectionTitle>Your devices</SectionTitle>
      <ListCard>
        {(devices.data ?? []).map((d) => (
          <ListRow key={d.id} icon={<Smartphone size={18} />} title={d.deviceName ?? d.platform} subtitle={`v${d.appVersion ?? "?"} · active ${relativeTime(d.lastSeenAt)}`} chevron={false} />
        ))}
        {!devices.isLoading && (devices.data ?? []).length === 0 && <p className="px-4 py-4 text-center text-[13px] text-muted">No devices yet.</p>}
      </ListCard>

      <SectionTitle>About</SectionTitle>
      <Card className="space-y-1 text-[13px] text-muted">
        <p>Staffsy mobile · v0.1.0 · {Capacitor.getPlatform()}</p>
        <p>Server: {getApiBase() || "same-origin (dev proxy)"}</p>
        <p>Server time: {me ? fmtDate(me.serverTime) : "—"}</p>
        <p>No Google services or analytics SDKs are used by this app.</p>
      </Card>
    </Screen>
  );
}
