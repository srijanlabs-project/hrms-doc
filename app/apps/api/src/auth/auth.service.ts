import { Inject, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { User } from "@prisma/client";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { AuditService } from "../platform/audit/audit.service";
import { assertWithinLimit, consume, rateLimitingDisabled, RateLimitedError, refund, reset, tryConsume } from "../platform/rate-limit/attempt-limiter";
import { RequestContextService } from "../platform/context/request-context.service";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError } from "../platform/errors/errors";
import { AuthRepository } from "./auth.repository";
import { MOBILE_SESSION_TTL_MS, OTP_MAX_ATTEMPTS, OTP_TTL_MS, SESSION_TTL_MS } from "./constants";
import type { RequestOtpDto } from "./dto/request-otp.dto";
import type { VerifyOtpDto } from "./dto/verify-otp.dto";
import type { JwtPayload, MfaPendingPayload } from "./jwt-payload";
import { MfaService } from "./mfa/mfa.service";
import { OTP_PROVIDER, type OtpProvider, StaticDevOtpProvider } from "./otp/otp-provider";
import { describeError } from "../platform/security/log-mask";
import { isSessionTooOld, MAX_ACTIVE_SESSIONS_PER_USER, REFRESH_PER_SESSION_PER_HOUR } from "./session-policy";

export interface SessionDeviceInfo {
  userAgent?: string;
  ipAddress?: string;
  client?: "web" | "mobile";
  deviceLabel?: string;
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  client: "web" | "mobile";
  user: { id: string; email: string; roles: string[] };
}

export interface MfaPendingResult {
  mfaRequired: true;
  pendingToken: string;
}

export type VerifyOtpResult = LoginResult | MfaPendingResult;

const MFA_PENDING_TTL_S = 5 * 60;
const PROXY_SESSION_TTL_MS = 30 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
/** MFA-pending tokens already redeemed (jti -> expiry); a pending token works exactly once. */
const redeemedPendingTokens = new Map<string, number>();

/** Generic message for every login failure mode, per 01-authentication.md §4: never help enumerate accounts. */
const INVALID_CREDENTIALS_MESSAGE = "Invalid workspace, email, or code.";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly requestContext: RequestContextService,
    private readonly mfaService: MfaService,
    private readonly audit: AuditService,
    @Inject(OTP_PROVIDER) private readonly otpProvider: OtpProvider,
  ) {}

  /**
   * Always resolves the same way to the caller regardless of whether the
   * tenant/email is real, so the response can never be used to enumerate
   * accounts. `devOtp` is safe to return unconditionally in non-production:
   * it's a fixed constant either way, so its presence carries no
   * information about whether the account actually exists.
   */
  async requestOtp(dto: RequestOtpDto, ipAddress?: string): Promise<{ sent: true; devOtp?: string }> {
    const email = dto.email.trim().toLowerCase();
    // Throttling: a hard per-address cap (429), and a per-account cap that is silent (same response,
    // no new code) so it cannot be used to probe which accounts exist or to flood someone with codes.
    let accountThrottled = false;
    if (!rateLimitingDisabled()) {
      assertWithinLimit(`otp-req-ip:${ipAddress ?? "unknown"}`, 30, TEN_MINUTES_MS);
      accountThrottled = !consume(`otp-req:${dto.tenantCode.toLowerCase()}:${email}`, 5, TEN_MINUTES_MS);
    }
    const tenant = await this.repository.findTenantByCode(dto.tenantCode);
    const user =
      tenant && tenant.status === "active" ? await this.repository.findUserByEmail(tenant.id, email) : null;

    if (tenant && user && user.status === "Active" && !accountThrottled) {
      await this.repository.invalidateOutstandingOtpChallenges(tenant.id, user.id);
      let code: string | null = null;
      try {
        code = await this.otpProvider.send(email, {
          tenantCode: tenant.code,
          lookupMobileNumber: () => this.repository.findMobileNumberForUser(tenant.id, user.id),
        });
      } catch (err) {
        // Delivery is impossible for this user (e.g. no mobile number and no email channel). The caller still gets
        // the same answer as for any other request so this cannot be used to probe accounts; the operator sees why.
        this.logger.error(`Sign-in code could not be issued for a user in tenant ${tenant.code}: ${describeError(err)}`);
      }
      if (code) {
        const codeHash = await bcrypt.hash(code, 10);
        await this.repository.createOtpChallenge(tenant.id, user.id, codeHash, new Date(Date.now() + OTP_TTL_MS));
      } else {
        await bcrypt.hash("decoy", 10);
      }
    } else {
      // No real account to issue a challenge for -- still do comparable
      // bcrypt work so response timing can't be used to distinguish a real
      // account from a nonexistent one (the response body already can't).
      await bcrypt.hash("decoy", 10);
    }

    // The code is only ever echoed for the fixed development code in non-production; a real provider's code goes
    // to the user's inbox/phone and nowhere else.
    const staticCode = process.env.NODE_ENV !== "production" && (this.otpProvider.isStaticFor?.(dto.tenantCode) ?? false);
    const devOtp = staticCode ? StaticDevOtpProvider.DEV_CODE : undefined;
    return { sent: true, devOtp };
  }

  /**
   * Early-returns on each failure mode rather than equalizing timing across
   * them (contrast requestOtp's decoy hash). Acceptable while devOtp is a
   * fixed, publicly-logged constant -- that already defeats any real
   * security boundary here regardless of timing. Revisit alongside swapping
   * in a real OtpProvider for UAT.
   *
   * If the user has an Active MFA factor (see mfa/), this does NOT issue a
   * session — it returns a short-lived pendingToken that only
   * completeMfaChallenge() can redeem, so email-OTP alone is never enough
   * for an MFA-enrolled account.
   */
  async verifyOtp(dto: VerifyOtpDto, deviceInfo?: SessionDeviceInfo): Promise<VerifyOtpResult> {
    const sessionInfo: SessionDeviceInfo = { ...deviceInfo, client: dto.client ?? "web", deviceLabel: dto.deviceLabel };
    const correlationId = this.requestContext.correlationId;
    const accountKey = `otp-verify:${dto.tenantCode.toLowerCase()}:${dto.email.trim().toLowerCase()}`;
    if (!rateLimitingDisabled()) {
      assertWithinLimit(`otp-verify-ip:${deviceInfo?.ipAddress ?? "unknown"}`, 60, TEN_MINUTES_MS);
      assertWithinLimit(accountKey, 10, TEN_MINUTES_MS);
    }

    const tenant = await this.repository.findTenantByCode(dto.tenantCode);
    if (!tenant || tenant.status !== "active") {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }

    const email = dto.email.trim().toLowerCase();
    const user = await this.repository.findUserByEmail(tenant.id, email);
    if (!user || user.status !== "Active") {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }

    const challenge = await this.repository.findLatestOtpChallenge(tenant.id, user.id);
    if (!challenge || challenge.expiresAt < new Date() || challenge.attemptCount >= OTP_MAX_ATTEMPTS) {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }

    // Claim the attempt atomically BEFORE comparing, so parallel guesses cannot exceed the cap.
    if (!(await this.repository.reserveOtpAttempt(tenant.id, challenge.id, OTP_MAX_ATTEMPTS))) {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }
    const matches = await bcrypt.compare(dto.otp, challenge.codeHash);
    if (!matches) {
      await this.audit.recordForTenant(tenant.id, { actorUserId: user.id, entityType: "User", entityId: user.id, action: "Auth.loginFailed", after: { ipAddress: deviceInfo?.ipAddress, client: sessionInfo.client } });
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }
    // Two concurrent requests with the same correct code: only one may redeem it.
    if (!(await this.repository.consumeOtpChallengeOnce(tenant.id, challenge.id))) {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }
    reset(accountKey);

    const activeMfaFactor = await this.mfaService.findActiveFactorForUser(tenant.id, user.id);
    if (activeMfaFactor) {
      const payload: MfaPendingPayload = {
        sub: user.id,
        tenantId: tenant.id,
        purpose: "mfa-pending",
        jti: randomUUID(),
        client: sessionInfo.client,
        deviceLabel: sessionInfo.deviceLabel,
      };
      const pendingToken = this.jwtService.sign(payload, { expiresIn: MFA_PENDING_TTL_S });
      return { mfaRequired: true, pendingToken };
    }

    const result = await this.issueSession(tenant.id, user, sessionInfo);
    await this.audit.recordForTenant(tenant.id, { actorUserId: user.id, entityType: "User", entityId: user.id, action: "Auth.login", after: { ipAddress: deviceInfo?.ipAddress, client: sessionInfo.client } });
    return result;
  }

  async completeMfaChallenge(pendingToken: string, code: string, ipAddress?: string): Promise<LoginResult> {
    const correlationId = this.requestContext.correlationId;
    let payload: MfaPendingPayload;
    try {
      payload = this.jwtService.verify<MfaPendingPayload>(pendingToken);
    } catch {
      throw new AuthenticationAppError(correlationId, "Your MFA challenge has expired. Sign in again.");
    }
    if (payload.purpose !== "mfa-pending" || !payload.jti) {
      throw new AuthenticationAppError(correlationId, "Your MFA challenge has expired. Sign in again.");
    }
    const now = Date.now();
    for (const [id, expiresAt] of redeemedPendingTokens) if (expiresAt < now) redeemedPendingTokens.delete(id);
    if (redeemedPendingTokens.has(payload.jti)) {
      throw new AuthenticationAppError(correlationId, "Your MFA challenge has expired. Sign in again.");
    }
    // Authenticator codes are only 6 digits: cap guesses per person, not per token (a new token is one OTP away).
    // Tradeoff: a hard per-user cap (5 failures / 10 min) stops guessing, but a naive per-user key would let anyone
    // who merely holds a victim's pending token lock the victim out. So only FAILED attempts count (a slot is
    // reserved up front, which keeps parallel guesses honest, and handed back on success; refused calls record
    // nothing), and a separate per-IP cap (30 / 10 min) bounds one address spraying many accounts. Residual
    // exposure: an attacker holding a valid pending token (which needs the victim's email OTP first) can burn the
    // victim's 5 slots for up to 10 minutes; far narrower than before, and it never grants access.
    const mfaKey = `mfa-challenge:${payload.tenantId}:${payload.sub}`;
    const mfaIpKey = `mfa-challenge-ip:${ipAddress ?? "unknown"}`;
    let reservedUser = false;
    let reservedIp = false;
    if (!rateLimitingDisabled()) {
      reservedIp = tryConsume(mfaIpKey, 30, TEN_MINUTES_MS);
      reservedUser = reservedIp && tryConsume(mfaKey, 5, TEN_MINUTES_MS);
      if (!reservedUser) {
        if (reservedIp) refund(mfaIpKey);
        throw new RateLimitedError(Math.ceil(TEN_MINUTES_MS / 1000));
      }
    }

    const user = await this.repository.findUserById(payload.tenantId, payload.sub);
    if (!user || user.status !== "Active") {
      throw new AuthenticationAppError(correlationId, INVALID_CREDENTIALS_MESSAGE);
    }
    const factor = await this.mfaService.findActiveFactorForUser(payload.tenantId, user.id);
    if (!factor || !(await this.mfaService.verifyFactorCode(factor, code))) {
      await this.audit.recordForTenant(payload.tenantId, { actorUserId: user.id, entityType: "User", entityId: user.id, action: "Auth.mfaFailed" });
      throw new AuthenticationAppError(correlationId, "That code didn't match. Check your authenticator app and try again.");
    }

    redeemedPendingTokens.set(payload.jti, now + MFA_PENDING_TTL_S * 1000);
    // Success is not a failure: hand the reserved slots back.
    if (reservedIp) refund(mfaIpKey);
    reset(mfaKey);
    const result = await this.issueSession(payload.tenantId, user, { client: payload.client ?? "web", deviceLabel: payload.deviceLabel });
    await this.audit.recordForTenant(payload.tenantId, { actorUserId: user.id, entityType: "User", entityId: user.id, action: "Auth.login", after: { mfa: true, client: payload.client ?? "web" } });
    return result;
  }

  /**
   * Sliding session for mobile: a still-valid mobile session is extended and
   * a fresh token (same session id) is issued. Web sessions deliberately
   * cannot be refreshed — their 12h cookie is the fixed security window.
   */
  async refreshSession(): Promise<LoginResult> {
    const { tenantId, userId, sessionId } = this.requireAuthenticated();
    if (!rateLimitingDisabled()) assertWithinLimit(`refresh:${sessionId}`, REFRESH_PER_SESSION_PER_HOUR, 60 * 60 * 1000);
    const session = await this.repository.findActiveSession(tenantId, sessionId, userId);
    const user = await this.repository.findUserById(tenantId, userId);
    if (!session || !user || user.status !== "Active" || session.client !== "mobile" || session.revokedAt || session.expiresAt < new Date()) {
      throw new AuthenticationAppError(this.requestContext.correlationId, "This session cannot be refreshed.");
    }
    // Sliding sessions still have an absolute lifetime: after 90 days from first sign-in the user must sign in again.
    if (isSessionTooOld(session.issuedAt)) {
      throw new AuthenticationAppError(this.requestContext.correlationId, "This session has reached its maximum age. Sign in again.");
    }
    const expiresAt = new Date(Date.now() + MOBILE_SESSION_TTL_MS);
    await this.repository.extendSession(tenantId, sessionId, expiresAt);
    const payload: JwtPayload = { sub: user.id, tenantId, sid: sessionId, roles: user.roles };
    const token = this.jwtService.sign(payload, { expiresIn: Math.floor(MOBILE_SESSION_TTL_MS / 1000) });
    return { token, expiresAt, client: "mobile", user: { id: user.id, email: user.email, roles: user.roles } };
  }

  /**
   * Admin-initiated support login as another user (06-delegation.md-adjacent
   * "proxy login" from 03-identity-and-access). Never allowed into another
   * org_admin/hr_ops account — no privilege escalation via impersonation.
   * The new session is short-lived (30 min), carries the support user's id in the token
   * (so every audit row and the request context know who is really acting) and cannot
   * approve, reject, release or pay anything (AuthGuard) — the real person must decide.
   * Logging back in as themselves afterwards is the expected flow. Fully audited.
   */
  async proxyLogin(targetUserId: string): Promise<LoginResult> {
    const { tenantId, userId: actorUserId } = this.requireAuthenticated();
    const target = await this.repository.findUserById(tenantId, targetUserId);
    if (!target || target.status !== "Active") {
      throw new AuthenticationAppError(this.requestContext.correlationId, "That user cannot be signed in as.");
    }
    if (target.roles.some((role) => role === "org_admin" || role === "hr_ops")) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (actorUserId === targetUserId) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const result = await this.issueSession(tenantId, target, undefined, { impersonatorUserId: actorUserId });
    await this.audit.record({
      actorUserId,
      entityType: "User",
      entityId: targetUserId,
      action: "Auth.proxyLogin",
    });
    return result;
  }

  /** Same as proxyLogin(), but the caller only knows the employeeId (e.g. the Employee 360 page). */
  async proxyLoginByEmployee(employeeId: string): Promise<LoginResult> {
    const { tenantId } = this.requireAuthenticated();
    const target = await this.repository.findUserByEmployeeId(tenantId, employeeId);
    if (!target) {
      throw new AuthenticationAppError(this.requestContext.correlationId, "That employee has no login account.");
    }
    return this.proxyLogin(target.id);
  }

  async logout(): Promise<void> {
    const { tenantId, userId, sessionId } = this.requireAuthenticated();
    await this.repository.revokeSession(tenantId, sessionId);
    await this.audit.recordForTenant(tenantId, { actorUserId: userId, entityType: "User", entityId: userId, action: "Auth.logout" });
  }

  async getCurrentSession() {
    const { tenantId, userId } = this.requireAuthenticated();
    const user = await this.repository.findUserByIdWithEmployeeName(tenantId, userId);
    if (!user) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return {
      id: user.id,
      email: user.email,
      roles: user.roles,
      employeeId: user.employeeId,
      displayName: user.employee?.legalName ?? user.email,
      employeeStatus: user.employee?.status ?? null,
    };
  }

  /**
   * "Device management" catalog gap closure — a session now also carries
   * userAgent/ipAddress captured at login (null for sessions issued before
   * this shipped, or through the proxy-login/MFA paths, which don't thread
   * device info through). Still no separate fingerprint/trust-score model —
   * that would need a real device-fingerprinting vendor.
   */
  async listSessions() {
    const { tenantId, userId, sessionId } = this.requireAuthenticated();
    const sessions = await this.repository.findActiveSessionsForUser(tenantId, userId);
    return sessions.map((s) => ({
      id: s.id,
      issuedAt: s.issuedAt,
      expiresAt: s.expiresAt,
      isCurrent: s.id === sessionId,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      deviceLabel: s.deviceLabel,
    }));
  }

  async revokeSessionById(id: string): Promise<void> {
    const { tenantId, userId } = this.requireAuthenticated();
    const revoked = await this.repository.revokeSessionForUser(tenantId, userId, id);
    if (!revoked) throw new NotFoundAppError("OBJ-SESSION", "That session could not be found.");
    await this.audit.recordForTenant(tenantId, { actorUserId: userId, entityType: "User", entityId: userId, action: "Auth.sessionRevoked", after: { sessionId: id } });
  }

  private async issueSession(
    tenantId: string,
    user: User,
    deviceInfo?: SessionDeviceInfo,
    options?: { impersonatorUserId?: string },
  ): Promise<LoginResult> {
    const client = deviceInfo?.client ?? "web";
    const ttlMs = options?.impersonatorUserId ? PROXY_SESSION_TTL_MS : client === "mobile" ? MOBILE_SESSION_TTL_MS : SESSION_TTL_MS;
    const expiresAt = new Date(Date.now() + ttlMs);
    const session = await this.repository.createSession(tenantId, user.id, expiresAt, deviceInfo);
    // At most 10 active sessions per user (web and mobile together): the oldest beyond that are revoked.
    // Support (proxy) sessions are not counted against the target's own devices.
    if (!options?.impersonatorUserId) await this.repository.enforceSessionCap(tenantId, user.id, MAX_ACTIVE_SESSIONS_PER_USER);

    const payload: JwtPayload = { sub: user.id, tenantId, sid: session.id, roles: user.roles, imp: options?.impersonatorUserId };
    const token = this.jwtService.sign(payload, { expiresIn: Math.floor(ttlMs / 1000) });

    return { token, expiresAt, client, user: { id: user.id, email: user.email, roles: user.roles } };
  }

  private requireAuthenticated(): { tenantId: string; userId: string; sessionId: string } {
    const { tenantId, userId, sessionId } = this.requestContext.store ?? {};
    if (!tenantId || !userId || !sessionId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId, sessionId };
  }
}
