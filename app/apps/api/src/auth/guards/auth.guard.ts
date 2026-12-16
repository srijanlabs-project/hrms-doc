import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { GqlExecutionContext } from "@nestjs/graphql";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { AuthRepository } from "../auth.repository";
import { SESSION_COOKIE_NAME } from "../constants";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import type { JwtPayload } from "../jwt-payload";

const SIGN_IN_MESSAGE = "Sign in to continue.";

/** Account states (spec section 14) whose existing sessions must stop working at once. */
const BLOCKED_USER_STATUSES = ["Locked", "Suspended", "Deprovisioned"];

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
    const bearer = /^Bearer\s+(.+)$/i.exec(req.headers?.authorization ?? "")?.[1];
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE_NAME] ?? bearer;
    if (!token) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(token);
    } catch {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    const session = await this.authRepository.findActiveSession(payload.tenantId, payload.sid, payload.sub);
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    // Roles and account state come from the database, not the token: a demoted, suspended or
    // offboarded person must lose access immediately, not when their (up to 30-day mobile) session ends.
    const user = await this.authRepository.findUserById(payload.tenantId, payload.sub);
    if (!user || BLOCKED_USER_STATUSES.includes(user.status)) {
      throw new AuthenticationAppError(correlationId, SIGN_IN_MESSAGE);
    }

    this.requestContext.setAuthenticated({
      tenantId: payload.tenantId,
      userId: payload.sub,
      sessionId: payload.sid,
      roles: user.roles,
    });
    return true;
  }
}
