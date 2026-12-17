import { Logger } from "@nestjs/common";

const DEV_JWT_SECRET = "dev-only-insecure-secret-change-me";
const MIN_JWT_SECRET_LENGTH = 16;

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** JWT signing secret. Refuses to fall back to the public development secret in production. */
export function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET;
  if (!configured) {
    if (isProduction()) {
      throw new Error("JWT_SECRET must be set in production (generate one with: openssl rand -hex 32).");
    }
    return DEV_JWT_SECRET;
  }
  if (isProduction() && (configured === DEV_JWT_SECRET || configured.length < MIN_JWT_SECRET_LENGTH)) {
    throw new Error("JWT_SECRET is the development default or too short for production.");
  }
  return configured;
}

/** FIELD_ENCRYPTION_KEY must decode to exactly 32 bytes whenever it is set (any environment). */
export function assertEncryptionKeyShape(): void {
  const configured = process.env.FIELD_ENCRYPTION_KEY;
  if (configured && Buffer.from(configured, "base64").length !== 32) {
    throw new Error("FIELD_ENCRYPTION_KEY must be 32 random bytes, base64-encoded (openssl rand -base64 32).");
  }
}

/**
 * Called once at boot. Hard failures are the ones that would silently expose every tenant; items that
 * are known UAT limitations (static OTP, development encryption key) are logged loudly instead so an
 * existing UAT deployment keeps running while the operator fixes the configuration.
 */
export function assertProductionConfig(): void {
  resolveJwtSecret();
  assertEncryptionKeyShape();
  if (!isProduction()) return;

  const logger = new Logger("ProductionConfig");
  if (!process.env.PLATFORM_PROVISIONING_KEY) {
    logger.warn("PLATFORM_PROVISIONING_KEY is not set: tenant provisioning is DISABLED (fails closed).");
  }
  if (!process.env.FIELD_ENCRYPTION_KEY) {
    logger.error(
      "FIELD_ENCRYPTION_KEY is not set: sensitive fields (bank account numbers, MFA secrets) are encrypted with a publicly known development key. Set it before holding real data.",
    );
  }
  if (process.env.ALLOW_STATIC_OTP !== "true") {
    logger.error(
      "The static OTP provider (code 123456) is the only sign-in provider wired up: anyone who knows a company code and an email can sign in as that user. Replace it with the real SMS/email provider before real data or wider access. Set ALLOW_STATIC_OTP=true to acknowledge and silence this message for a closed UAT.",
    );
  }
}
