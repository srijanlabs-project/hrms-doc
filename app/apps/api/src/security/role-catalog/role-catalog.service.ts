import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreatePermissionDefinitionDto } from "./dto/create-permission-definition.dto";
import type { CreateRoleDefinitionDto } from "./dto/create-role-definition.dto";
import { RoleCatalogRepository } from "./role-catalog.repository";

/**
 * "Security: Governed roles/permissions catalog" catalog gap closure —
 * org_admin/hr_ops only (see controller's @Roles guard). Purely a reference
 * catalog: nothing here is consulted by RolesGuard or any @Roles() decorator
 * at runtime — see schema.prisma's PermissionDefinition comment for why that
 * is a deliberate scope boundary, not an oversight.
 */
@Injectable()
export class RoleCatalogService {
  constructor(
    private readonly repository: RoleCatalogRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async createPermission(dto: CreatePermissionDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.createPermission(tenantId, dto);
  }

  async listPermissions() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllPermissions(tenantId);
  }

  async createRole(dto: CreateRoleDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.createRole(tenantId, dto);
  }

  async listRoles() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllRoles(tenantId);
  }

  async linkPermission(roleId: string, permissionId: string) {
    const { tenantId } = this.requireAuthenticated();
    const [role, permission] = await Promise.all([
      this.repository.findRoleById(tenantId, roleId),
      this.repository.findPermissionById(tenantId, permissionId),
    ]);
    if (!role) throw new NotFoundAppError("OBJ-ROLE-DEFINITION", "Role definition not found.");
    if (!permission) throw new NotFoundAppError("OBJ-PERMISSION-DEFINITION", "Permission definition not found.");
    await this.repository.linkPermission(tenantId, roleId, permissionId);
    return this.repository.findRoleById(tenantId, roleId);
  }

  async unlinkPermission(roleId: string, permissionId: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.unlinkPermission(tenantId, roleId, permissionId);
    return this.repository.findRoleById(tenantId, roleId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
