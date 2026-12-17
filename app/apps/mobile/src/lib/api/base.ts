import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

const KEY = "staffsy.apiBase";
/** The server URL baked in at build time. Production builds refuse to build without it (see vite.config.ts). */
const BUILD_DEFAULT = (import.meta.env.VITE_API_BASE as string | undefined) ?? (import.meta.env.DEV ? "http://10.0.2.2:3000" : "");

/** The sign-in "Server settings" override exists only in dev builds or when explicitly enabled at build time. */
export const serverSettingsAllowed: boolean = import.meta.env.DEV || import.meta.env.VITE_ALLOW_SERVER_SETTINGS === "true";

let base = "";
let loaded = false;

/** Hosts where plain http is acceptable: loopback, the Android emulator's host alias and private LAN ranges. */
function isLocalHost(host: string): boolean {
  if (host === "localhost" || host === "10.0.2.2" || host === "127.0.0.1") return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  return /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/** Returns an error message when the URL must not be used as the API base, else null. */
export function validateApiBase(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return "Enter a full URL such as https://hr.example.com.";
  }
  if (u.protocol === "https:") return null;
  if (u.protocol === "http:" && isLocalHost(u.hostname)) return null;
  return "Only https:// servers are allowed (http:// only for localhost, 10.0.2.2, 10.x and 192.168.x).";
}

/** In a desktop browser the Vite dev proxy serves /api same-origin (empty base); on a phone the base is an absolute server URL. */
export async function loadApiBase(): Promise<string> {
  if (loaded) return base;
  if (Capacitor.isNativePlatform()) {
    if (serverSettingsAllowed) {
      const { value } = await Preferences.get({ key: KEY });
      base = (value && !validateApiBase(value) ? value : BUILD_DEFAULT).replace(/\/+$/, "");
    } else {
      // Production: fixed to the build-time URL. Drop any override an earlier build stored.
      await Preferences.remove({ key: KEY }).catch(() => undefined);
      base = BUILD_DEFAULT.replace(/\/+$/, "");
    }
  } else {
    base = "";
  }
  loaded = true;
  return base;
}

export function getApiBase(): string {
  return base;
}

/** Lets a tester point a dev/UAT build at a different server from the sign-in screen. Throws on a disallowed URL. */
export async function setApiBase(url: string): Promise<void> {
  if (!serverSettingsAllowed) throw new Error("Server settings are disabled in this build.");
  const problem = validateApiBase(url);
  if (problem) throw new Error(problem);
  base = url.trim().replace(/\/+$/, "");
  await Preferences.set({ key: KEY, value: base });
}

export function defaultApiBase(): string {
  return BUILD_DEFAULT;
}
