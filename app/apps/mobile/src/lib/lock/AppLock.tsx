import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { App as CapApp } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";
import { Lock } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { authenticateUser, isNative } from "@/lib/native";
import { LeafMark } from "@/ui/extras";
import { Button } from "@/ui/kit";

const KEY = "staffsy.pref.appLock";
const EVENT = "staffsy:applock-changed";
/** Returning to the app after longer than this in the background requires unlocking again. */
const RELOCK_AFTER_MS = 60_000;

export async function getAppLockEnabled(): Promise<boolean> {
  return (await Preferences.get({ key: KEY })).value === "1";
}

export async function setAppLockEnabled(enabled: boolean): Promise<void> {
  await Preferences.set({ key: KEY, value: enabled ? "1" : "0" });
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Locks the app behind the device biometric / PIN / pattern (androidx.biometric) on cold start and after >60s in the
 * background, when the user turned it on in Settings. If no secure lock screen is enrolled the OS prompt resolves as
 * "unavailable" and the app opens — users are never locked out of their own app.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(false);
  const busy = useRef(false);
  const hiddenAt = useRef<number | null>(null);
  const shell = useRef<HTMLDivElement>(null);

  const prompt = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await authenticateUser();
      if (r.success) setLocked(false);
    } finally {
      // The OS credential screen briefly backgrounds the app; ignore that blip.
      setTimeout(() => (busy.current = false), 400);
    }
  }, []);

  // Read the setting; on a cold start with the lock on, start locked and prompt.
  useEffect(() => {
    let alive = true;
    const read = async () => {
      const on = isNative() && (await getAppLockEnabled());
      if (alive) setEnabled(on);
      return on;
    };
    void read().then((on) => {
      if (alive && on) {
        setLocked(true);
        void prompt();
      }
    });
    const onChange = () => void read();
    window.addEventListener(EVENT, onChange);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, onChange);
    };
  }, [prompt]);

  useEffect(() => {
    if (!isNative()) return;
    const sub = CapApp.addListener("appStateChange", ({ isActive }) => {
      if (busy.current) return;
      if (!isActive) {
        hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      hiddenAt.current = null;
      if (enabled && away > RELOCK_AFTER_MS) {
        setLocked(true);
        void prompt();
      }
    });
    return () => void sub.then((h) => h.remove());
  }, [enabled, prompt]);

  // Keep the covered UI out of reach of screen readers / focus while locked.
  const isLocked = locked && enabled !== false && status === "in";
  useEffect(() => {
    const el = shell.current;
    if (!el) return;
    if (isLocked) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [isLocked]);

  return (
    <>
      <div ref={shell} className="h-full" aria-hidden={isLocked || undefined}>
        {children}
      </div>
      {isLocked && (
        <div role="dialog" aria-modal="true" aria-label="App locked" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-[#fff9ef] px-8 text-center">
          <LeafMark size={64} />
          <div>
            <h1 className="flex items-center justify-center gap-2 text-xl font-semibold"><Lock size={20} className="text-brand-700" /> Staffsy is locked</h1>
            <p className="mt-1 text-[14px] text-muted">Use your fingerprint, face or device PIN to continue.</p>
          </div>
          <Button onClick={() => void prompt()}>Unlock</Button>
        </div>
      )}
    </>
  );
}
