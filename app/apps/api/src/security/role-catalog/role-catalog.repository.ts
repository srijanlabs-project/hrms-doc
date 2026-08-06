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
}
