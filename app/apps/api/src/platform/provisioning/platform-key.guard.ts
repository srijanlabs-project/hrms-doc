import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { RequestContextService } from "../context/request-context.service";
import { ForbiddenAppError } from "../errors/errors";
import { assertWithinLimit, rateLimitingDisabled } from "../rate-limit/attempt-limiter";

const HEADER_NAME = "x-platform-key";
const DEV_KEY = "dev-only-platform-key-change-me";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Gates tenant provisioning — an operation that by definition happens
 * before any tenant session exists, so it can't be protected by the normal
 * AuthGuard/RolesGuard (those require a resolved tenant). A shared secret
 * (PLATFORM_PROVISIONING_KEY) stands in for a real platform-admin identity
 * system, which this build has no other use for — same "swap-in behind one
 * seam" discipline as StaticDevOtpProvider/StaticDevAiProvider, just a
 * guard instead of a provider interface.
 *
 * Production has no default key: with the variable unset the endpoint is disabled (fails closed).
 * The comparison is constant-time and guesses are rate limited per client address.
 */
@Injectable()
export class PlatformKeyGuard implements CanActivate {
  constructor(private readonly requestContext: RequestContextService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!rateLimitingDisabled()) {
      assertWithinLimit(`platform-key:${req.ip ?? "unknown"}`, 10, 15 * 60 * 1000);
    }

    const provided = req.header(HEADER_NAME);
    const configured = process.env.PLATFORM_PROVISIONING_KEY;
    const expected = configured ?? (process.env.NODE_ENV === "production" ? undefined : DEV_KEY);

    const placeholder = expected !== undefined && /^(change-?me|changeme|secret|password)$/i.test(expected);
    if (!provided || !expected || (placeholder && process.env.NODE_ENV === "production") || !timingSafeEqual(digest(provided), digest(expected))) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    return true;
  }
}
