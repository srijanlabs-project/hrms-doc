/** Mirrors the canonical envelope in docs/07-appendices/17-error-payload-schema-and-recovery-patterns.md. */
export interface ApiErrorPayload {
  errorRef: string;
  code: string;
  category: string;
  severity: string;
  httpStatus: number;
  message: string;
  userAction?: string;
  retryable: boolean;
  tenantSafe: boolean;
  correlationId: string;
  objectRef?: string;
  fieldErrors?: { field: string; code: string; message: string }[];
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  constructor(public readonly payload: ApiErrorPayload) {
    super(payload.message);
  }
}

/** Builds an ApiError for failures that never produced the canonical JSON envelope (proxy 502 HTML, network drop, empty body). */
export function syntheticApiError(httpStatus: number, message: string, code = "CLIENT-UNEXPECTED-RESPONSE"): ApiError {
  return new ApiError({
    errorRef: "CLIENT",
    code,
    category: httpStatus === 0 ? "Network" : "Unexpected",
    severity: "Error",
    httpStatus,
    message,
    retryable: httpStatus === 0 || httpStatus >= 500,
    tenantSafe: true,
    correlationId: "",
  });
}

function statusMessage(status: number): string {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "The requested item was not found.";
  if (status === 413) return "That upload is too large.";
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status === 502 || status === 503 || status === 504) return "The server is temporarily unavailable. Please try again in a moment.";
  if (status >= 500) return "The server hit an unexpected error. Please try again.";
  return `The server returned an unexpected response (${status}).`;
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Registered once by AuthProvider: invoked on any 401 from a non-auth endpoint (expired/revoked session). */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/**
 * Shared response handling for every JSON endpoint (also used by the multipart upload clients):
 *  - tolerates non-JSON bodies (e.g. an HTML 502 page from a proxy) and empty 204s instead of throwing a raw SyntaxError,
 *  - surfaces a readable ApiError either way,
 *  - reports 401s (except from /auth/* where 401 is an expected answer, e.g. wrong OTP or "no session yet") to the session-expiry handler.
 */
export async function parseApiResponse<T>(res: Response, path: string): Promise<T> {
  const raw = await res.text();
  let body: unknown = undefined;
  let parsed = false;
  if (raw.length > 0) {
    try {
      body = JSON.parse(raw);
      parsed = true;
    } catch {
      parsed = false;
    }
  }

  if (res.status === 401 && !path.startsWith("/auth/")) {
    unauthorizedHandler?.();
  }

  if (!res.ok) {
    const envelope = parsed ? (body as { error?: ApiErrorPayload } | null)?.error : undefined;
    if (envelope && typeof envelope.message === "string") throw new ApiError(envelope);
    throw syntheticApiError(res.status, statusMessage(res.status));
  }

  if (!parsed) {
    if (res.status === 204 || raw.length === 0) return undefined as T;
    throw syntheticApiError(res.status, "The server sent a response the app could not read. Please try again.");
  }
  return (body as { data: T }).data;
}

/** fetch() that converts a network failure into a readable ApiError instead of a bare TypeError. */
export async function safeFetch(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw syntheticApiError(0, "Could not reach the server. Check your connection and try again.", "CLIENT-NETWORK");
  }
}

/**
 * Hand-written typed fetch client. Fast-follow per the tech-stack ADR
 * (docs/06-cross-cutting-specs/19): once OpenAPI YAML is authored for the
 * org and people services, this becomes a generated client instead.
 *
 * Tenant identity now comes from the httpOnly session cookie (Phase 3
 * AuthGuard), not a client-supplied header — a client can no longer claim a
 * tenant it doesn't have a session for. `credentials: "include"` is set
 * explicitly so cookies are sent even if the API is ever served from a
 * different origin than the Vite dev proxy's same-origin default.
 */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await safeFetch(`/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  return parseApiResponse<T>(res, path);
}
