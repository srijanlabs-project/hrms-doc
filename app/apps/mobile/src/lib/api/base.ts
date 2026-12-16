import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

const KEY = "staffsy.apiBase";
/** Android emulator's alias for the dev machine's localhost. Real builds set VITE_API_BASE to the https server. */
const BUILD_DEFAULT = (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://10.0.2.2:3000";

let base = "";
let loaded = false;

/** In a desktop browser the Vite dev proxy serves /api same-origin (empty base); on a phone the base is an absolute server URL. */
export async function loadApiBase(): Promise<string> {
  if (loaded) return base;
  if (Capacitor.isNativePlatform()) {
    const { value } = await Preferences.get({ key: KEY });
    base = (value ?? BUILD_DEFAULT).replace(/\/+$/, "");
  } else {
    base = "";
  }
  loaded = true;
  return base;
}

export function getApiBase(): string {
  return base;
}

/** Lets a tester point a UAT/dev build at a different server from the sign-in screen. */
export async function setApiBase(url: string): Promise<void> {
  base = url.trim().replace(/\/+$/, "");
  await Preferences.set({ key: KEY, value: base });
}

export function defaultApiBase(): string {
  return BUILD_DEFAULT;
}
