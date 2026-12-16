import { Preferences } from "@capacitor/preferences";

export interface StoredSession {
  token: string;
  /** ISO timestamp the server gave us; the token is refreshed well before this. */
  expiresAt: string;
  tenantCode: string;
  email: string;
}

const KEY = "staffsy.session";
let current: StoredSession | null = null;
const listeners = new Set<(s: StoredSession | null) => void>();

export async function loadSession(): Promise<StoredSession | null> {
  const { value } = await Preferences.get({ key: KEY });
  try {
    current = value ? (JSON.parse(value) as StoredSession) : null;
  } catch {
    current = null;
  }
  if (current && new Date(current.expiresAt).getTime() <= Date.now()) current = null;
  return current;
}

export function getSession(): StoredSession | null {
  return current;
}

export async function saveSession(session: StoredSession): Promise<void> {
  current = session;
  await Preferences.set({ key: KEY, value: JSON.stringify(session) });
  listeners.forEach((l) => l(current));
}

export async function clearSession(): Promise<void> {
  current = null;
  await Preferences.remove({ key: KEY });
  listeners.forEach((l) => l(null));
}

export function onSessionChange(fn: (s: StoredSession | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
