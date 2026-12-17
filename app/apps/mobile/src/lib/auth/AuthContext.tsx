import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPublic } from "@/lib/api/client";
import { getApiBase, loadApiBase } from "@/lib/api/base";
import { getInstallId } from "@/lib/install";
import type { Bootstrap, SyncResult } from "@/lib/api/types";
import { getDeviceInfo, showLocalNotification, startBackgroundSync, stopBackgroundSync } from "@/lib/native";
import { flushIfOnline } from "@/lib/punchQueue";
import { refreshPunchReminder } from "@/lib/reminder";
import { purgeLocalData } from "@/lib/purge";
import { useToast } from "@/ui/kit";
import { clearSession, getSession, loadSession, onSessionChange, saveSession } from "./session";

interface LoginInput { tenantCode: string; email: string; otp: string }
type LoginOutcome = { ok: true } | { ok: false; mfaPendingToken: string };

interface AuthApi {
  status: "loading" | "out" | "in";
  requestOtp(tenantCode: string, email: string): Promise<{ devOtp?: string }>;
  login(input: LoginInput): Promise<LoginOutcome>;
  completeMfa(pendingToken: string, code: string, tenantCode: string, email: string): Promise<void>;
  logout(): Promise<void>;
  /** Present only when signed in; undefined while the first bootstrap is in flight. */
  me: Bootstrap | undefined;
  meLoading: boolean;
  meError: Error | null;
  refetchMe(): void;
}

const Ctx = createContext<AuthApi | null>(null);
export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
};

const SYNC_SINCE_KEY = "staffsy.lastSync";
/** While the app is open, new notifications arrive within this many seconds of the server creating them. */
const FOREGROUND_SYNC_MS = 15_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthApi["status"]>("loading");
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    (async () => {
      await loadApiBase();
      setStatus((await loadSession()) ? "in" : "out");
    })();
    return onSessionChange((s) => {
      if (!s) qc.clear();
      setStatus(s ? "in" : "out");
    });
  }, [qc]);

  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => apiGet<Bootstrap>("/mobile/bootstrap"),
    enabled: status === "in",
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const requestOtp = useCallback(async (tenantCode: string, email: string) => {
    const r = await apiPublic<{ sent: boolean; devOtp?: string }>("/auth/otp/request", { tenantCode, email });
    return { devOtp: r.devOtp };
  }, []);

  const finishLogin = useCallback(async (data: { token: string; expiresAt: string }, tenantCode: string, email: string) => {
    await saveSession({ token: data.token, expiresAt: data.expiresAt, tenantCode, email });
  }, []);

  const login = useCallback(
    async ({ tenantCode, email, otp }: LoginInput): Promise<LoginOutcome> => {
      const deviceLabel = Capacitor.isNativePlatform() ? `Staffsy Android app` : "Staffsy (browser)";
      const data = await apiPublic<{ token?: string; expiresAt?: string; mfaRequired?: true; pendingToken?: string }>("/auth/otp/verify", {
        tenantCode,
        email,
        otp,
        client: "mobile",
        deviceLabel,
      });
      if (data.mfaRequired && data.pendingToken) return { ok: false, mfaPendingToken: data.pendingToken };
      await finishLogin(data as { token: string; expiresAt: string }, tenantCode, email);
      return { ok: true };
    },
    [finishLogin],
  );

  const completeMfa = useCallback(
    async (pendingToken: string, code: string, tenantCode: string, email: string) => {
      const data = await apiPublic<{ token: string; expiresAt: string }>("/auth/mfa/challenge", { pendingToken, code });
      await finishLogin(data, tenantCode, email);
    },
    [finishLogin],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost("/auth/logout");
    } catch {
      /* revoke is best-effort; local sign-out must always succeed */
    }
    await stopBackgroundSync();
    await purgeLocalData();
    await clearSession();
  }, []);

  /* ---- signed-in housekeeping: device registry + Google-free "push" via polling ---- */
  const installIdRef = useRef<string>("");
  useEffect(() => {
    if (status !== "in") return;
    let cancelled = false;

    (async () => {
      installIdRef.current = await getInstallId();
      const device = await getDeviceInfo();
      apiPost("/mobile/devices", {
        installId: installIdRef.current,
        platform: "android",
        deviceName: device.deviceModel || (Capacitor.isNativePlatform() ? "Android" : "Browser"),
        osVersion: device.osVersion,
        appVersion: "0.1.0",
      }).catch(() => undefined);
    })();

    const sync = async () => {
      if (cancelled || document.visibilityState === "hidden") return;
      const session = getSession();
      if (!session) return;
      try {
        const { value } = await Preferences.get({ key: SYNC_SINCE_KEY });
        const since = value ?? new Date(Date.now() - 60_000).toISOString();
        const res = await apiGet<SyncResult>(`/mobile/sync?since=${encodeURIComponent(since)}&installId=${installIdRef.current}`);
        await Preferences.set({ key: SYNC_SINCE_KEY, value: res.serverTime });
        for (const n of res.notifications) {
          toast.info(n.title);
          if (!Capacitor.isNativePlatform()) continue;
          // The app is in the foreground, so a toast is enough; the OS notification is reserved for the background job.
        }
        qc.setQueryData<Bootstrap>(["bootstrap"], (b) => (b ? { ...b, counts: res.counts } : b));
        if (res.notifications.length) qc.invalidateQueries({ queryKey: ["notifications"] });
        // Keep the background job's cursor + token current so it never re-announces what the user already saw.
        await startBackgroundSync(getApiBase(), getSession()!.token, res.serverTime);
        // Back online with punches queued while offline? Send them now.
        const flushed = await flushIfOnline();
        if (flushed?.sent) {
          toast.success(`${flushed.sent} offline punch${flushed.sent === 1 ? "" : "es"} synced.`);
          void qc.invalidateQueries({ queryKey: ["bootstrap"] });
          void qc.invalidateQueries({ queryKey: ["attendance"] });
        }
        flushed?.rejected.forEach((x) => toast.error(`An offline punch was refused: ${x.message}`));
      } catch {
        /* transient — next tick retries */
      }
    };

    sync();
    const timer = setInterval(sync, FOREGROUND_SYNC_MS);
    const onVisible = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [status, qc, toast]);

  // Referenced so the foreground-notification helper stays tree-shake-safe if later wired to a setting.
  void showLocalNotification;

  // Re-evaluate the "forgot to punch" reminder whenever the profile/attendance state refreshes (open, resume, after a punch).
  const meData = bootstrap.data;
  useEffect(() => {
    if (meData) void refreshPunchReminder(meData).catch(() => undefined);
  }, [meData]);

  const value = useMemo<AuthApi>(
    () => ({
      status,
      requestOtp,
      login,
      completeMfa,
      logout,
      me: bootstrap.data,
      meLoading: bootstrap.isLoading,
      meError: bootstrap.error as Error | null,
      refetchMe: () => void bootstrap.refetch(),
    }),
    [status, requestOtp, login, completeMfa, logout, bootstrap.data, bootstrap.isLoading, bootstrap.error, bootstrap.refetch],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
