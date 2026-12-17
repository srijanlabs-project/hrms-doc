export interface JwtPayload {
  sub: string;
  tenantId: string;
  sid: string;
  roles: string[];
  /** Present only on proxy-login tokens: the support user who is acting as `sub`. */
  imp?: string;
}

/** Signed after email-OTP succeeds for an MFA-enrolled account; redeemable only via POST /auth/mfa/challenge. */
export interface MfaPendingPayload {
  sub: string;
  tenantId: string;
  purpose: "mfa-pending";
  jti?: string;
  /** Carried through so completing MFA issues the same kind of session the login started as. */
  client?: "web" | "mobile";
  deviceLabel?: string;
}
