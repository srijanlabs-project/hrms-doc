import { Injectable } from "@nestjs/common";
import type { PermissionDefinition, Prisma, RoleDefinition } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type RoleDefinitionWithPermissions = RoleDefinition & { permissionLinks: { permission: PermissionDefinition }[] };

const includePermissions = {
  permissionLinks: { include: { permission: true } },
} satisfies Prisma.RoleDefinitionInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class RoleCatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  createPermission(tenantId: string, data: Omit<Prisma.PermissionDefinitionUncheckedCreateInput, "tenantId">): Promise<PermissionDefinition> {
    return this.prisma.withTenant(tenantId, (tx) => tx.permissionDefinition.create({ data: { ...data, tenantId } }));
  }

  findAllPermissions(tenantId: string): Promise<PermissionDefinition[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.permissionDefinition.findMany({ where: { tenantId }, orderBy: [{ category: "asc" }, { code: "asc" }] }));
  }

  findPermissionById(tenantId: string, id: string): Promise<PermissionDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.permissionDefinition.findFirst({ where: { id, tenantId } }));
  }

  findPermissionByCode(tenantId: string, code: string): Promise<PermissionDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.permissionDefinition.findFirst({ where: { tenantId, code } }));
  }

  updatePermission(
    tenantId: string,
    id: string,
    data: { name?: string; category?: string; description?: string },
  ): Promise<PermissionDefinition> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.permissionDefinition.updateMany({ where: { id, tenantId }, data });
      return tx.permissionDefinition.findFirstOrThrow({ where: { id, tenantId } });
    });
  }

  async deletePermission(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.permissionDefinition.deleteMany({ where: { id, tenantId } }));
  }

  findRoleByCode(tenantId: string, code: string): Promise<RoleDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.roleDefinition.findFirst({ where: { tenantId, code } }));
  }

  updateRole(tenantId: string, id: string, data: { name?: string; description?: string }): Promise<RoleDefinitionWithPermissions> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.roleDefinition.updateMany({ where: { id, tenantId }, data });
      return tx.roleDefinition.findFirstOrThrow({ where: { id, tenantId }, include: includePermissions });
    });
  }

  /** Non-deleted login users who currently hold this role code (User.roles is the source of truth for assignments). */
  countUsersWithRole(tenantId: string, code: string): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) => tx.user.count({ where: { tenantId, deletedAt: null, roles: { has: code } } }));
  }

  async deleteRole(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.roleDefinition.deleteMany({ where: { id, tenantId } }));
  }

  createRole(tenantId: string, data: Omit<Prisma.RoleDefinitionUncheckedCreateInput, "tenantId">): Promise<RoleDefinition> {
    return this.prisma.withTenant(tenantId, (tx) => tx.roleDefinition.create({ data: { ...data, tenantId } }));
  }

  findAllRoles(tenantId: string): Promise<RoleDefinitionWithPermissions[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.roleDefinition.findMany({ where: { tenantId }, include: includePermissions, orderBy: { code: "asc" } }),
    );
  }

  findRoleById(tenantId: string, id: string): Promise<RoleDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.roleDefinition.findFirst({ where: { id, tenantId } }));
  }

  async linkPermission(tenantId: string, roleId: string, permissionId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.roleDefinitionPermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        create: { tenantId, roleId, permissionId },
        update: {},
      }),
    );
  }

  async unlinkPermission(tenantId: string, roleId: string, permissionId: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.roleDefinitionPermission.deleteMany({ where: { tenantId, roleId, permissionId } }),
    );
  }

  /**
   * "Permissions enforcement" catalog gap closure — does any of the given
   * role codes (User.roles) hold a link to a PermissionDefinition with this
   * code?
   *
   * Fails OPEN (returns true / "allowed") when the tenant has never defined
   * this permission code at all — this is what keeps @RequiresPermission()
   * additive on an already-live route: for every tenant that hasn't opted
   * into governing this specific action via the catalog, behavior is
   * byte-identical to before. Once an admin creates a PermissionDefinition
   * with this exact code (RoleCatalogService.createPermission), enforcement
   * switches on and now genuinely requires a RoleDefinitionPermission link.
   */
  async hasPermission(tenantId: string, roleCodes: string[], permissionCode: string): Promise<boolean> {
    const permissionExists = await this.prisma.withTenant(tenantId, (tx) =>
      tx.permissionDefinition.findFirst({ where: { tenantId, code: permissionCode } }),
    );
    if (!permissionExists) return true;
    if (roleCodes.length === 0) return false;

    const match = await this.prisma.withTenant(tenantId, (tx) =>
      tx.roleDefinitionPermission.findFirst({
        where: {
          tenantId,
          role: { tenantId, code: { in: roleCodes } },
          permission: { tenantId, code: permissionCode },
        },
      }),
    );
    return match !== null;
  }
}
