import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuditService } from "../../platform/audit/audit.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import type { CreatePermissionDefinitionDto } from "./dto/create-permission-definition.dto";
import type { CreateRoleDefinitionDto } from "./dto/create-role-definition.dto";
import type { UpdatePermissionDefinitionDto } from "./dto/update-permission-definition.dto";
import type { UpdateRoleDefinitionDto } from "./dto/update-role-definition.dto";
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
    private readonly auditService: AuditService,
  ) {}

  async createPermission(dto: CreatePermissionDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    if (await this.repository.findPermissionByCode(tenantId, dto.code)) {
      throw new ValidationAppError([{ field: "code", code: "DUPLICATE", message: "A permission with this code already exists." }]);
    }
    const created = await this.repository.createPermission(tenantId, dto);
    await this.auditService.record({ entityType: "PermissionDefinition", entityId: created.id, action: "Created", after: { code: created.code } });
    return created;
  }

  async updatePermission(id: string, dto: UpdatePermissionDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findPermissionById(tenantId, id);
    if (!existing) throw new NotFoundAppError("OBJ-PERMISSION-DEFINITION", "Permission definition not found.");
    const updated = await this.repository.updatePermission(tenantId, id, dto);
    await this.auditService.record({
      entityType: "PermissionDefinition",
      entityId: id,
      action: "Updated",
      before: { name: existing.name, category: existing.category, description: existing.description },
      after: { name: updated.name, category: updated.category, description: updated.description },
    });
    return updated;
  }

  /** Deleting a permission also removes its role links (cascade). If a route enforces this code, enforcement switches OFF for it again (fails open once undefined). */
  async deletePermission(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findPermissionById(tenantId, id);
    if (!existing) throw new NotFoundAppError("OBJ-PERMISSION-DEFINITION", "Permission definition not found.");
    await this.repository.deletePermission(tenantId, id);
    await this.auditService.record({ entityType: "PermissionDefinition", entityId: id, action: "Deleted", before: { code: existing.code } });
    return { deleted: true };
  }

  async listPermissions() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllPermissions(tenantId);
  }

  async createRole(dto: CreateRoleDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    if (await this.repository.findRoleByCode(tenantId, dto.code)) {
      throw new ValidationAppError([{ field: "code", code: "DUPLICATE", message: "A role with this code already exists." }]);
    }
    const created = await this.repository.createRole(tenantId, dto);
    await this.auditService.record({ entityType: "RoleDefinition", entityId: created.id, action: "Created", after: { code: created.code } });
    return created;
  }

  async updateRole(id: string, dto: UpdateRoleDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findRoleById(tenantId, id);
    if (!existing) throw new NotFoundAppError("OBJ-ROLE-DEFINITION", "Role definition not found.");
    const updated = await this.repository.updateRole(tenantId, id, dto);
    await this.auditService.record({
      entityType: "RoleDefinition",
      entityId: id,
      action: "Updated",
      before: { name: existing.name, description: existing.description },
      after: { name: updated.name, description: updated.description },
    });
    return updated;
  }

  /** System roles (the built-in login roles) cannot be deleted from the catalog, nor can a role that users still hold. */
  async deleteRole(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findRoleById(tenantId, id);
    if (!existing) throw new NotFoundAppError("OBJ-ROLE-DEFINITION", "Role definition not found.");
    if (existing.isSystemRole) {
      throw new ValidationAppError([{ field: "roleId", code: "SYSTEM_ROLE", message: "System roles cannot be deleted." }]);
    }
    const holders = await this.repository.countUsersWithRole(tenantId, existing.code);
    if (holders > 0) {
      throw new ValidationAppError([
        { field: "roleId", code: "ROLE_IN_USE", message: `${holders} user(s) still hold this role. Remove it from them in User Access first.` },
      ]);
    }
    await this.repository.deleteRole(tenantId, id);
    await this.auditService.record({ entityType: "RoleDefinition", entityId: id, action: "Deleted", before: { code: existing.code } });
    return { deleted: true };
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
    await this.auditService.record({ entityType: "RoleDefinition", entityId: roleId, action: "PermissionLinked", after: { permission: permission.code } });
    return this.repository.findRoleById(tenantId, roleId);
  }

  async unlinkPermission(roleId: string, permissionId: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.unlinkPermission(tenantId, roleId, permissionId);
    await this.auditService.record({ entityType: "RoleDefinition", entityId: roleId, action: "PermissionUnlinked", after: { permissionId } });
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
