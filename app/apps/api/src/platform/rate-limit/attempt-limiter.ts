import { HttpException, HttpStatus } from "@nestjs/common";

/**
 * Tiny in-memory sliding-window limiter for abuse-prone endpoints (OTP request/verify, MFA, provisioning).
 * Per-process by design: the deployment is a single API instance today. Moving to several replicas means
 * swapping this for a shared store (Redis); the call sites would not change.
 */
const hits = new Map<string, number[]>();
const MAX_KEYS = 50_000;

function prune(now: number): void {
  for (const [key, stamps] of hits) {
    // Entries are only kept while their newest hit is still inside the longest window we ever use (1h).
    if (stamps.length === 0 || now - stamps[stamps.length - 1]! > 60 * 60 * 1000) hits.delete(key);
  }
}

const cleanup = setInterval(() => prune(Date.now()), 5 * 60 * 1000);
cleanup.unref();

/**
 * True while limiting is switched off: unit/e2e test runs, an explicit operator override, and local
 * development (many logins from one address) unless RATE_LIMIT_ENABLED=true. Production always limits.
 */
export function rateLimitingDisabled(): boolean {
  if (process.env.RATE_LIMIT_DISABLED === "true") return true;
  if (process.env.NODE_ENV === "test") return true;
  return process.env.NODE_ENV !== "production" && process.env.RATE_LIMIT_ENABLED !== "true";
}

/** Records one hit for `key` and returns false once more than `max` hits landed inside `windowMs`. */
export function consume(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (hits.size > MAX_KEYS) prune(now);
  const fresh = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  fresh.push(now);
  hits.set(key, fresh);
  return fresh.length <= max;
}

export class RateLimitedError extends HttpException {
  constructor(retryAfterSeconds: number) {
    super(
      {
        error: {
          errorRef: "ERR-RATE-001",
          code: "RATE-001",
          category: "rate-limit",
          severity: "medium",
          message: "Too many attempts. Please wait a few minutes and try again.",
          userAction: "Wait and retry.",
          retryable: true,
          tenantSafe: true,
          details: { retryAfterSeconds },
        },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Records a hit and throws a 429 when `key` exceeded `max` hits within `windowMs`. */
export function assertWithinLimit(key: string, max: number, windowMs: number): void {
  if (!consume(key, max, windowMs)) {
    throw new RateLimitedError(Math.ceil(windowMs / 1000));
  }
}

/**
 * Atomic check-and-record: counts a hit only while fewer than `max` hits sit inside `windowMs`.
 * When the key is already at its cap the call is refused WITHOUT recording anything, so blocked requests
 * do not extend their own lockout. Pair with `refund` to uncount a hit that turned out to be legitimate.
 */
export function tryConsume(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (hits.size > MAX_KEYS) prune(now);
  const fresh = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (fresh.length >= max) {
    hits.set(key, fresh);
    return false;
  }
  fresh.push(now);
  hits.set(key, fresh);
  return true;
}

/** Removes the most recent hit for `key` (e.g. a reserved attempt that succeeded). */
export function refund(key: string): void {
  const stamps = hits.get(key);
  if (!stamps) return;
  stamps.pop();
  if (stamps.length === 0) hits.delete(key);
}

/** Forgets `key` (call after a successful login so a legitimate user is not penalised for earlier typos). */
export function reset(key: string): void {
  hits.delete(key);
}

/** Test helper. */
export function clearAllLimits(): void {
  hits.clear();
}
