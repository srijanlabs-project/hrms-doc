/** A session can never be refreshed past this age, however often it was extended (forces a fresh sign-in). */
export const MAX_SESSION_AGE_MS = 90 * 24 * 60 * 60 * 1000;
/** Concurrent active sessions (web and mobile together) per user. */
export const MAX_ACTIVE_SESSIONS_PER_USER = 10;
/** POST auth/refresh calls allowed per session per hour. */
export const REFRESH_PER_SESSION_PER_HOUR = 30;

export function isSessionTooOld(issuedAt: Date, now: number = Date.now()): boolean {
  return now - issuedAt.getTime() > MAX_SESSION_AGE_MS;
}

/** Given a user's active sessions, returns the ids of the oldest ones that exceed `max` (newest are kept). */
export function sessionsToRevoke(sessions: ReadonlyArray<{ id: string; issuedAt: Date }>, max: number = MAX_ACTIVE_SESSIONS_PER_USER): string[] {
  if (sessions.length <= max) return [];
  const oldestFirst = [...sessions].sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime() || a.id.localeCompare(b.id));
  return oldestFirst.slice(0, sessions.length - max).map((s) => s.id);
}
