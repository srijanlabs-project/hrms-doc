import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { GqlExecutionContext } from "@nestjs/graphql";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, ForbiddenAppError } from "../../platform/errors/errors";
import { AuthRepository } from "../auth.repository";
import { SESSION_COOKIE_NAME } from "../constants";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import type { JwtPayload } from "../jwt-payload";

const SIGN_IN_MESSAGE = "Sign in to continue.";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Token claims feed straight into database lookups: only well-formed UUID strings are accepted. */
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_PATTERN.test(value);

/** Account states (spec section 14) whose existing sessions must stop working at once. */
const BLOCKED_USER_STATUSES = ["Locked", "Suspended", "Deprovisioned"];

const TENANT_STATUS_TTL_MS = 30_000;
const DECISION_PATH = /\/(approve|reject|decide|release|finali[sz]e|verify|pay|mark-paid|settle|sign|acknowledge|accept)(\/|$)/i;

/**
 * Global guard (registered in AppModule). Verifies the session cookie's JWT
 * signature and expiry, then confirms the session hasn't been revoked in the
 * database, then overwrites the request context's tenantId/userId/roles
 * with these verified values — closing the gap where Phase 1/2 trusted a
 * client-supplied X-Tenant-Code header for every request.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly authRepository: AuthRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  private readonly tenantStatusCache = new Map<string, { active: boolean; checkedAt: number }>();

  private async isTenantActive(tenantId: string): Promise<boolean> {
    const cached = this.tenantStatusCache.get(tenantId);
    if (cached && Date.now() - cached.checkedAt < TENANT_STATUS_TTL_MS) return cached.active;
    const status = await this.authRepository.findTenantStatus(tenantId);
    const active = status === "active";
    this.tenantStatusCache.set(tenantId, { active, checkedAt: Date.now() });
    return active;
  }

  private isDecisionRequest(req: Request): boolean {
    return req.method !== "GET" && req.method !== "HEAD" && DECISION_PATH.test(req.path ?? req.url ?? "");
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // GraphQL requests share this same global guard — the driver's context
    // type is "graphql", not "http", so switchToHttp() would resolve the
    // resolver's root/args instead of the real Express request. Pull the
    // actual req out of the GqlExecutionContext instead (Apollo's default
    // context factory always includes {req, res}). REST requests are
    // completely unaffected by this branch.
    const req =
      context.getType<string>() === "graphql"
        ? GqlExecutionContext.create(context).getContext().req
        : context.switchToHttp().getRequest<Request>();
    const correlationId = this.requestContext.correlationId;
    // Web sends the httpOnly session cookie; the mobile app sends the same JWT as a bearer token.
    // Both are tried (cookie first): a stale cookie in a shared browser must not shadow a valid bearer.
    const bearer = /^Bearer\s+(.+)$/i.exec(req.headers?.authorization ?? "")?.[1];
    const cookieToken = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE_NAME];
    const candidates = [cookieToken, bearer].filter((t): t is string => Boolean(t));
    if (candidates.length === 0) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    let payload: (JwtPayload & { purpose?: string }) | undefined;
    for (const candidate of candidates) {
      try {
        payload = this.jwtService.verify<JwtPayload & { purpose?: string }>(candidate);
        break;
      } catch {
        // try the next candidate
      }
    }
    // Only a full session token is accepted: the short-lived MFA-pending token ("purpose") and any
    // token without a session id must never be usable as a session.
    if (
      !payload ||
      payload.purpose ||
      typeof (payload as { exp?: unknown }).exp !== "number" ||
      !isUuid(payload.sid) ||
      !isUuid(payload.sub) ||
      !isUuid(payload.tenantId) ||
      (payload.imp !== undefined && !isUuid(payload.imp))
    ) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    const session = await this.authRepository.findActiveSession(payload.tenantId, payload.sid, payload.sub);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    if (!(await this.isTenantActive(payload.tenantId))) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    // Roles and account state come from the database, not the token: a demoted, suspended or
    // offboarded person must lose access immediately, not when their (up to 30-day mobile) session ends.
    const user = await this.authRepository.findUserById(payload.tenantId, payload.sub);
    if (!user || BLOCKED_USER_STATUSES.includes(user.status)) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    // A support user signed in as someone else may look and assist, but never decide: approvals,
    // releases and payments must come from the real person (segregation of duties).
    if (payload.imp && this.isDecisionRequest(req)) {
      throw new ForbiddenAppError(correlationId);
    }

    this.requestContext.setAuthenticated({
      tenantId: payload.tenantId,
      userId: payload.sub,
      sessionId: payload.sid,
      roles: user.roles,
      impersonatorUserId: payload.imp,
    });
    return true;
  }
}
