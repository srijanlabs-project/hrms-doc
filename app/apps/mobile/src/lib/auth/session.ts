import { Preferences } from "@capacitor/preferences";
import { secureGet, secureRemove, secureSet } from "@/lib/native";

export interface StoredSession {
  token: string;
  /** ISO timestamp the server gave us; the token is refreshed well before this. */
  expiresAt: string;
  tenantCode: string;
  email: string;
}

/**
 * The session lives in the Android-Keystore-backed secure store (plugin `secure*`; localStorage only in a desktop
 * browser during development). Between requests the token is held in memory only — never in Preferences/localStorage
 * on a phone.
 */
const SECURE_KEY = "session";
const LEGACY_KEY = "staffsy.session";
let current: StoredSession | null = null;
const listeners = new Set<(s: StoredSession | null) => void>();

export async function loadSession(): Promise<StoredSession | null> {
  // First run of a hardened build: delete any plaintext token an older version stored.
  await Preferences.remove({ key: LEGACY_KEY }).catch(() => undefined);
  try {
    const raw = await secureGet(SECURE_KEY);
    current = raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    current = null;
  }
  if (current && new Date(current.expiresAt).getTime() <= Date.now()) {
    current = null;
    await secureRemove(SECURE_KEY);
  }
  return current;
}

export function getSession(): StoredSession | null {
  return current;
}

export async function saveSession(session: StoredSession): Promise<void> {
  current = session;
  await secureSet(SECURE_KEY, JSON.stringify(session));
  listeners.forEach((l) => l(current));
}

export async function clearSession(): Promise<void> {
  current = null;
  await secureRemove(SECURE_KEY);
  await Preferences.remove({ key: LEGACY_KEY }).catch(() => undefined);
  listeners.forEach((l) => l(null));
}

export function onSessionChange(fn: (s: StoredSession | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
