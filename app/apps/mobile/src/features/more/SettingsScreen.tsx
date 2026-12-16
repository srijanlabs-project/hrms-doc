import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import { MapPin, ShieldCheck, Smartphone } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { getApiBase } from "@/lib/api/base";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, relativeTime } from "@/lib/format";
import { Card, ListCard, ListRow, Notice, Screen, SectionTitle } from "@/ui/kit";

interface Device { id: string; deviceName: string | null; platform: string; appVersion: string | null; lastSeenAt: string }

export function SettingsScreen() {
  const { me } = useAuth();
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
