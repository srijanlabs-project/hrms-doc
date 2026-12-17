import { isSessionTooOld, MAX_SESSION_AGE_MS, sessionsToRevoke } from "./session-policy";

describe("session policy", () => {
  it("flags sessions older than 90 days", () => {
    const now = Date.now();
    expect(isSessionTooOld(new Date(now - MAX_SESSION_AGE_MS + 1000), now)).toBe(false);
    expect(isSessionTooOld(new Date(now - MAX_SESSION_AGE_MS - 1000), now)).toBe(true);
  });

  it("revokes only the oldest sessions beyond the cap", () => {
    const sessions = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, issuedAt: new Date(2026, 0, i + 1) }));
    expect(sessionsToRevoke(sessions.reverse(), 10).sort()).toEqual(["s0", "s1"]);
  });

  it("does nothing at or below the cap", () => {
    const sessions = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, issuedAt: new Date(2026, 0, i + 1) }));
    expect(sessionsToRevoke(sessions, 10)).toEqual([]);
  });
});
