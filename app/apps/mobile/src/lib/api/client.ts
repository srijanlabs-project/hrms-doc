import { clearSession, getSession, saveSession } from "@/lib/auth/session";
import { getApiBase } from "./base";

export interface ApiErrorPayload {
  errorRef?: string;
  code: string;
  httpStatus: number;
  message: string;
  userAction?: string;
  correlationId?: string;
  fieldErrors?: { field: string; code: string; message: string }[];
}

export class ApiError extends Error {
  constructor(public readonly payload: ApiErrorPayload) {
    super(payload.message);
  }
  get status() {
    return this.payload.httpStatus;
  }
  /** The most specific human message available — field messages (e.g. geofence reasons) beat the generic "fields are invalid". */
  get friendly(): string {
    return this.payload.fieldErrors?.[0]?.message ?? this.payload.message;
  }
}

export class NetworkError extends Error {
  constructor() {
    super("Can't reach the server. Check your connection and try again.");
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const err = (body as { error?: ApiErrorPayload } | null)?.error;
  return new ApiError(err ?? { code: "HTTP", httpStatus: status, message: `Request failed (${status}).` });
}

async function rawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const session = getSession();
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (init.body && !(init.body instanceof FormData) && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  try {
    return await fetch(`${getApiBase()}/api/v1${path}`, { ...init, headers });
  } catch {
    throw new NetworkError();
  }
}

/** Mobile sessions last 30 days but slide: renew once less than 20 days remain, in the background of normal use. */
const REFRESH_WHEN_REMAINING_MS = 20 * 24 * 60 * 60 * 1000;
let refreshing: Promise<void> | null = null;

async function maybeRefresh(): Promise<void> {
  const session = getSession();
  if (!session || new Date(session.expiresAt).getTime() - Date.now() > REFRESH_WHEN_REMAINING_MS) return;
  refreshing ??= (async () => {
    try {
      const res = await rawFetch("/auth/refresh", { method: "POST" });
      if (res.ok) {
        const { data } = (await res.json()) as { data: { token: string; expiresAt: string } };
        await saveSession({ ...session, token: data.token, expiresAt: data.expiresAt });
      }
    } catch {
      /* best effort — the existing token is still valid until its real expiry */
    } finally {
      refreshing = null;
    }
  })();
  await refreshing;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  await maybeRefresh();
  const res = await rawFetch(path, init);
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && getSession()) await clearSession();
    throw toApiError(res.status, body);
  }
  return (body as { data: T }).data;
}

export const apiGet = <T>(path: string) => api<T>(path);
export const apiPost = <T>(path: string, payload?: unknown) =>
  api<T>(path, { method: "POST", body: payload === undefined ? undefined : JSON.stringify(payload) });
export const apiPut = <T>(path: string, payload?: unknown) =>
  api<T>(path, { method: "PUT", body: payload === undefined ? undefined : JSON.stringify(payload) });

/** Binary download (payslip PDFs, etc.) with the same auth + error handling. */
export async function apiBlob(path: string): Promise<Blob> {
  await maybeRefresh();
  const res = await rawFetch(path);
  if (!res.ok) {
    if (res.status === 401 && getSession()) await clearSession();
    throw toApiError(res.status, await res.json().catch(() => null));
  }
  return res.blob();
}

/** Unauthenticated calls (login). */
export async function apiPublic<T>(path: string, payload: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${getApiBase()}/api/v1${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new NetworkError();
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, body);
  return (body as { data: T }).data;
}
