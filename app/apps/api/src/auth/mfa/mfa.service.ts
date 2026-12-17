import { Injectable } from "@nestjs/common";
import { authenticator } from "otplib";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { createHash } from "node:crypto";
import { EncryptionService } from "../../platform/security/encryption.service";
import { assertWithinLimit, rateLimitingDisabled, reset } from "../../platform/rate-limit/attempt-limiter";
import { MfaRepository } from "./mfa.repository";
import { matchTotpStep } from "./totp-step";

const ATTEMPT_LIMIT = 5;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;
const MAX_TRACKED_SECRETS = 10_000;

/** Encrypted secrets look like "iv.tag.ciphertext"; a base32 secret never contains a dot. */
function isEncryptedSecret(value: string): boolean {
  return value.includes(".");
}

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-MFA-001",
    code: "MFA-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-MFA-FACTOR",
  });
}

/**
 * MFA engine (Identity and Access, 03-mfa.md) — v1 slice: authenticator-app
 * (TOTP) factor only, one factor per user, no adaptive/step-up triggering,
 * no break-glass bypass. Real login-time effect lives in AuthService, which
 * calls findActiveFactorForUser()/verifyCode() below.
 */
@Injectable()
export class MfaService {
  /**
   * Instantiated directly (it is stateless beyond the FIELD_ENCRYPTION_KEY env var) so the Auth
   * module's provider list does not need to change.
   */
  private readonly encryption = new EncryptionService();
  /** In-process replay guard for the synchronous verifyCode() path, keyed by a hash of the secret. */
  private readonly lastStepBySecret = new Map<string, number>();

  constructor(
    private readonly repository: MfaRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  private limit(action: string, userId: string) {
    if (rateLimitingDisabled()) return;
    assertWithinLimit(`mfa:${action}:${userId}`, ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS);
  }

  /** Plaintext secret for a stored value, whether it is encrypted or a legacy plaintext one. */
  private plainSecret(stored: string): string {
    return isEncryptedSecret(stored) ? this.encryption.decrypt(stored) : stored;
  }

  async enroll(email: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const active = await this.repository.findActiveForUser(tenantId, userId);
    if (active) {
      throw stateConflict("MFA is already active for this account. Revoke it first to re-enroll.");
    }
    const pending = await this.repository.findPendingForUser(tenantId, userId);
    if (pending) {
      await this.repository.deletePending(tenantId, pending.id);
    }
    const secretBase32 = authenticator.generateSecret();
    const factor = await this.repository.create(tenantId, userId, this.encryption.encrypt(secretBase32));
    return {
      factorId: factor.id,
      secret: secretBase32,
      otpauthUri: authenticator.keyuri(email, "Staffsy", secretBase32),
    };
  }

  async confirmEnrollment(code: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    this.limit("confirm", userId);
    const pending = await this.repository.findPendingForUser(tenantId, userId);
    if (!pending) {
      throw new NotFoundAppError("OBJ-MFA-FACTOR", "No pending MFA enrollment found. Start enrollment again.");
    }
    const step = matchTotpStep(this.plainSecret(pending.secretBase32), code);
    if (step === null) {
      throw stateConflict("That code didn't match. Check your authenticator app and try again.");
    }
    reset(`mfa:confirm:${userId}`);
    // The confirming code is consumed so it cannot be replayed at the first login.
    return this.toPublic(await this.repository.activate(tenantId, pending.id, step));
  }

  async listFactors() {
    const { tenantId, userId } = this.requireAuthenticated();
    const factors = await this.repository.findAllForUser(tenantId, userId);
    return factors.map((f) => ({ id: f.id, type: f.type, status: f.status, createdAt: f.createdAt, verifiedAt: f.verifiedAt }));
  }

  /** Revoking needs a fresh, not-previously-used code from the factor's own authenticator app. */
  async revoke(id: string, code: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    this.limit("revoke", userId);
    const factor = await this.repository.findById(tenantId, id);
    if (!factor || factor.userId !== userId || factor.status === "Revoked") {
      throw new NotFoundAppError("OBJ-MFA-FACTOR", "MFA factor not found.");
    }
    if (!(await this.verifyFactorCode(factor, code))) {
      throw stateConflict("That code didn't match. Check your authenticator app and try again.");
    }
    reset(`mfa:revoke:${userId}`);
    return this.toPublic(await this.repository.revoke(tenantId, id));
  }

  /** Never return the secret (or replay bookkeeping) to the client after enrollment. */
  private toPublic(f: { id: string; type: string; status: string; createdAt: Date; verifiedAt: Date | null; revokedAt?: Date | null }) {
    return { id: f.id, type: f.type, status: f.status, createdAt: f.createdAt, verifiedAt: f.verifiedAt, revokedAt: f.revokedAt ?? null };
  }

  /** Called by AuthService during login — not authenticated-request-scoped, so it takes tenantId/userId directly. */
  findActiveFactorForUser(tenantId: string, userId: string) {
    return this.repository.findActiveForUser(tenantId, userId);
  }

  /**
   * Verifies a code against a stored factor and consumes its time-step (DB-backed, atomic), so the
   * same code is refused a second time. Prefer this over verifyCode() at login.
   */
  async verifyFactorCode(factor: { id: string; tenantId: string; secretBase32: string; lastUsedTotpStep?: number | null }, code: string): Promise<boolean> {
    const plain = this.plainSecret(factor.secretBase32);
    const step = matchTotpStep(plain, code);
    if (step === null) return false;
    if (factor.lastUsedTotpStep != null && step <= factor.lastUsedTotpStep) return false;
    const upgraded = isEncryptedSecret(factor.secretBase32) ? undefined : this.encryption.encrypt(plain);
    return this.repository.claimTotpStep(factor.tenantId, factor.id, step, upgraded);
  }

  /**
   * Synchronous check kept for existing callers (AuthService login challenge). Accepts encrypted or
   * legacy plaintext secrets, and refuses a code whose time-step was already accepted by this process.
   * New call sites should use verifyFactorCode() for the persistent, multi-instance-safe guarantee.
   */
  verifyCode(secretBase32: string, code: string): boolean {
    const secret = this.plainSecret(secretBase32);
    const step = matchTotpStep(secret, code);
    if (step === null) return false;
    const key = createHash("sha256").update(secret).digest("hex");
    const last = this.lastStepBySecret.get(key);
    if (last !== undefined && step <= last) return false;
    if (this.lastStepBySecret.size >= MAX_TRACKED_SECRETS) this.lastStepBySecret.clear();
    this.lastStepBySecret.set(key, step);
    return true;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
