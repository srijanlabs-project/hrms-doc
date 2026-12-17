import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { SESSION_COOKIE_NAME } from "../../auth/constants";
import { AppError } from "../errors/app-error";
import { renderAppError } from "../errors/render-error";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** Content types an HTML form (or a no-preflight cross-site fetch) can send without a CORS preflight. */
const FORM_CONTENT_TYPES = ["text/plain", "application/x-www-form-urlencoded"];

export interface OriginCheckInput {
  method: string;
  /** Whether the request carries the httpOnly session cookie (the only credential a browser attaches by itself). */
  hasSessionCookie: boolean;
  origin?: string;
  secFetchSite?: string;
  contentType?: string;
  /** The Host the server believes it was reached on (the Host header). */
  host?: string;
  /** X-Forwarded-Host, which the caller must only pass when the deployment trusts its proxy. */
  forwardedHost?: string;
  allowedOrigins: readonly string[];
}

export type OriginCheckResult = { ok: true } | { ok: false; reason: "cross-origin" | "cross-site" | "form-content-type" };

/** Parses the comma-separated ALLOWED_ORIGINS list into normalised origins (scheme://host[:port], lowercase). */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/\/+$/, ""))
    .filter((entry) => entry.length > 0);
}

function hostOf(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Pure CSRF decision. Only cookie-authenticated, state-changing requests are examined: bearer-token clients
 * (mobile, integrations) and anonymous calls cannot be forged by a third-party page, and GET/HEAD never mutate.
 */
export function checkOrigin(input: OriginCheckInput): OriginCheckResult {
  if (!MUTATING_METHODS.has(input.method.toUpperCase()) || !input.hasSessionCookie) return { ok: true };

  const contentType = (input.contentType ?? "").split(";")[0]!.trim().toLowerCase();
  if (FORM_CONTENT_TYPES.includes(contentType)) return { ok: false, reason: "form-content-type" };

  const origin = input.origin?.trim();
  let originMatches = false;
  if (origin) {
    const originHost = hostOf(origin);
    const hosts = [input.host, input.forwardedHost].filter((h): h is string => !!h).map((h) => h.toLowerCase());
    const sameHost = originHost !== null && hosts.includes(originHost);
    const listed = input.allowedOrigins.includes(origin.toLowerCase().replace(/\/+$/, ""));
    originMatches = sameHost || listed;
    if (!originMatches) return { ok: false, reason: "cross-origin" };
  }

  if (input.secFetchSite?.toLowerCase() === "cross-site" && !originMatches) return { ok: false, reason: "cross-site" };
  return { ok: true };
}

function csrfError(): AppError {
  return new AppError({
    errorRef: "ERR-CSRF-001",
    code: "CSRF-001",
    category: "authorization",
    severity: "high",
    httpStatus: 403,
    message: "This request was blocked because it did not come from the application.",
    userAction: "Reload the page and try again.",
    retryable: false,
    tenantSafe: true,
  });
}

/**
 * Express middleware: rejects cross-site state-changing requests that ride the session cookie.
 * SameSite=Lax already blocks most of these; this is the defence-in-depth layer (older browsers, same-site
 * sibling subdomains, top-level form posts). Install after cookieParser().
 */
export function originCheckMiddleware(options?: { allowedOrigins?: readonly string[]; trustProxy?: boolean }) {
  const allowedOrigins = options?.allowedOrigins ?? parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  const trustProxy = options?.trustProxy ?? true;
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookies = (req as Request & { cookies?: Record<string, unknown> }).cookies;
    const result = checkOrigin({
      method: req.method,
      hasSessionCookie: typeof cookies?.[SESSION_COOKIE_NAME] === "string",
      origin: req.get("origin") ?? undefined,
      secFetchSite: req.get("sec-fetch-site") ?? undefined,
      contentType: req.get("content-type") ?? undefined,
      host: req.get("host") ?? undefined,
      forwardedHost: trustProxy ? req.get("x-forwarded-host")?.split(",")[0]?.trim() : undefined,
      allowedOrigins,
    });
    if (result.ok) {
      next();
      return;
    }
    renderAppError(res, csrfError(), req.get("x-correlation-id") ?? randomUUID());
  };
}
