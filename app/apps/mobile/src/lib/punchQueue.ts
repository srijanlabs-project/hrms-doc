import { Network } from "@capacitor/network";
import { ApiError, apiPost, NetworkError } from "@/lib/api/client";
import { isNative, secureGet, secureSet } from "@/lib/native";

/**
 * Offline punches. A punch made without connectivity keeps its REAL capture time and location in the encrypted
 * secure store and is submitted when the network returns. The server stays authoritative: it only honours a capture
 * time inside its backdate window (24 h), flags the punch "OFFLINE", and applies geofence rules itself.
 */
const KEY = "pending.punches";
const EVENT = "staffsy:punch-queue";

export interface PendingPunch {
  id: string;
  direction: "In" | "Out";
  capturedAt: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  mockLocation?: boolean;
  installId?: string;
  deviceModel?: string;
  osVersion?: string;
  wifiBssid?: string;
  wifiSsid?: string;
}

async function read(): Promise<PendingPunch[]> {
  try {
    const raw = await secureGet(KEY);
    return raw ? (JSON.parse(raw) as PendingPunch[]) : [];
  } catch {
    return [];
  }
}

async function write(items: PendingPunch[]): Promise<void> {
  await secureSet(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export const listPending = read;

export async function enqueuePunch(p: Omit<PendingPunch, "id" | "capturedAt"> & { capturedAt?: string }): Promise<PendingPunch> {
  const item: PendingPunch = { ...p, id: crypto.randomUUID(), capturedAt: p.capturedAt ?? new Date().toISOString() };
  await write([...(await read()), item]);
  return item;
}

export function onQueueChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

export interface FlushResult {
  sent: number;
  rejected: { punch: PendingPunch; message: string }[];
  stillPending: number;
}

let flushing: Promise<FlushResult> | null = null;

/** Sends queued punches oldest-first. Stops at the first connectivity failure; drops (and reports) ones the server refuses. */
export function flushPunches(): Promise<FlushResult> {
  flushing ??= (async () => {
    const queue = await read();
    const result: FlushResult = { sent: 0, rejected: [], stillPending: queue.length };
    const keep: PendingPunch[] = [];
    let offline = false;
    for (const p of queue) {
      if (offline) {
        keep.push(p);
        continue;
      }
      try {
        await apiPost("/attendance/punch", { ...p, id: undefined });
        result.sent += 1;
      } catch (e) {
        if (e instanceof NetworkError) {
          offline = true;
          keep.push(p);
        } else if (e instanceof ApiError && (e.status >= 500 || e.status === 429)) {
          keep.push(p);
        } else {
          result.rejected.push({ punch: p, message: e instanceof ApiError ? e.friendly : "The server refused this punch." });
        }
      }
    }
    if (keep.length !== queue.length) await write(keep);
    result.stillPending = keep.length;
    return result;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Flush now if there is anything queued and the device reports a connection. */
export async function flushIfOnline(): Promise<FlushResult | null> {
  if ((await read()).length === 0) return null;
  if (isNative()) {
    const s = await Network.getStatus().catch(() => ({ connected: true }));
    if (!s.connected) return null;
  } else if (!navigator.onLine) return null;
  return flushPunches();
}
