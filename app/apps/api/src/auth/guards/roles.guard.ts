import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RequestContextService } from "../../platform/context/request-context.service";
import { ForbiddenAppError } from "../../platform/errors/errors";
import { RoleCatalogRepository } from "../../security/role-catalog/role-catalog.repository";
import { REQUIRES_PERMISSION_KEY } from "../decorators/requires-permission.decorator";
import { ROLES_KEY } from "../decorators/roles.decorator";

/**
 * Global guard, runs after AuthGuard. No @Roles() on a route means "any
 * authenticated user". @RequiresPermission(code) is a second, independent
 * check (see its own doc comment and RoleCatalogRepository.hasPermission's
 * fail-open semantics) — both must pass when a route carries both
 * decorators.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly requestContext: RequestContextService,
    private readonly roleCatalogRepository: RoleCatalogRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const roles = this.requestContext.roles;
    if (required && required.length > 0 && !required.some((role) => roles.includes(role))) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    const requiredPermission = this.reflector.getAllAndOverride<string | undefined>(REQUIRES_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredPermission) {
      const tenantId = this.requestContext.tenantId;
      const hasPermission = !!tenantId && (await this.roleCatalogRepository.hasPermission(tenantId, roles, requiredPermission));
      if (!hasPermission) {
        throw new ForbiddenAppError(this.requestContext.correlationId);
      }
    }

    return true;
  }
}
