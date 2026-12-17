import { Logger } from "@nestjs/common";
import { parseStaticTenants, resolveOtpMode } from "../../auth/otp/otp-config";

const DEV_JWT_SECRET = "dev-only-insecure-secret-change-me";
const MIN_JWT_SECRET_LENGTH = 16;

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * True when this process is plainly a developer machine or a test run. Anything else (production, staging, UAT,
 * or any hosting platform that injects its own environment markers) must be configured with real secrets, so a
 * deployment that forgets NODE_ENV=production still cannot fall back to the public development secret.
 */
export function isLocalDevelopment(): boolean {
  const env = process.env.NODE_ENV;
  if (env !== undefined && env !== "development" && env !== "test") return false;
  const hosted = ["RAILWAY_ENVIRONMENT", "RAILWAY_PROJECT_ID", "RAILWAY_SERVICE_ID", "KUBERNETES_SERVICE_HOST", "DYNO", "WEBSITE_SITE_NAME", "K_SERVICE", "AWS_EXECUTION_ENV"];
  return !hosted.some((name) => process.env[name]);
}

/** JWT signing secret. Refuses to fall back to the public development secret in production. */
export function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET;
  if (!configured) {
    if (!isLocalDevelopment()) {
      throw new Error("JWT_SECRET must be set outside local development (generate one with: openssl rand -hex 32).");
    }
    return DEV_JWT_SECRET;
  }
  if (!isLocalDevelopment() && (configured === DEV_JWT_SECRET || configured.length < MIN_JWT_SECRET_LENGTH)) {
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
  assertOtpPolicy(process.env, logger);
}

/**
 * Production sign-in policy. When no real provider is configured, every tenant would sign in with the public
 * static code 123456, so boot is refused unless the operator explicitly accepts that (ALLOW_STATIC_OTP=true,
 * which still logs loudly). Tenants listed in STATIC_OTP_TENANTS (demo workspaces) are exempt from that check
 * only when a real provider covers all the others.
 */
export function assertOtpPolicy(env: NodeJS.ProcessEnv, logger: Pick<Logger, "warn" | "error"> = new Logger("ProductionConfig")): void {
  const mode = resolveOtpMode(env);
  const staticTenants = parseStaticTenants(env.STATIC_OTP_TENANTS);
  if (mode === "static") {
    if (env.ALLOW_STATIC_OTP !== "true") {
      throw new Error(
        "Sign-in codes are not configured: every tenant outside STATIC_OTP_TENANTS would accept the public static code 123456. Set SMTP_*/MSG91_* or ALLOW_STATIC_OTP=true.",
      );
    }
    logger.error(
      "ALLOW_STATIC_OTP=true: the static OTP (123456) is the only sign-in method. Anyone who knows a company code and an email can sign in as that user. Configure SMTP_* or MSG91_* before real data or wider access.",
    );
    return;
  }
  if (staticTenants.length > 0) {
    logger.warn(`Tenants on the static sign-in code (STATIC_OTP_TENANTS): ${staticTenants.join(", ")}. Anyone who knows their email addresses can sign in to them.`);
  }
}
