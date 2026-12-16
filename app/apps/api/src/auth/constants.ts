export const SESSION_COOKIE_NAME = "staffsy_session";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
/** Mobile sessions are long-lived (phones aren't shared kiosks) but sliding: POST auth/refresh extends them, and any session can still be revoked server-side. */
export const MOBILE_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
