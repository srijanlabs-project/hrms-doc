import { authenticator } from "otplib";

/**
 * Returns the TOTP time-step the code matches (current step plus/minus the configured window),
 * or null when it does not verify. otplib performs the code comparison; the step is what lets
 * callers refuse a second use of the same code.
 */
export function matchTotpStep(secretBase32: string, code: string, now: number = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = authenticator.checkDelta(code, secretBase32);
  if (delta === null || delta === undefined) return null;
  const stepSeconds = (authenticator.allOptions().step as number | undefined) ?? 30;
  return Math.floor(now / 1000 / stepSeconds) + delta;
}
