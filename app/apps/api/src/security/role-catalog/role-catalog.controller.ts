import { Controller, Delete, Get, HttpCode, Param, Post, Body } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreatePermissionDefinitionDto } from "./dto/create-permission-definition.dto";
import { CreateRoleDefinitionDto } from "./dto/create-role-definition.dto";
import { RoleCatalogService } from "./role-catalog.service";

/** HTTP only — no business logic. Reference catalog, not an enforcement layer — see role-catalog.service.ts. */
@Roles("org_admin", "hr_ops")
@Controller("security/role-catalog")
export class RoleCatalogController {
  constructor(private readonly service: RoleCatalogService) {}

  @Post("permissions")
  @HttpCode(201)
  async createPermission(@Body() dto: CreatePermissionDefinitionDto) {
    return { data: await this.service.createPermission(dto) };
  }

  @Get("permissions")
  async listPermissions() {
    return { data: await this.service.listPermissions() };
  }

  @Post("roles")
  @HttpCode(201)
  async createRole(@Body() dto: CreateRoleDefinitionDto) {
    return { data: await this.service.createRole(dto) };
  }

  @Get("roles")
  async listRoles() {
    return { data: await this.service.listRoles() };
  }

  @Post("roles/:roleId/permissions/:permissionId")
  @HttpCode(200)
  async linkPermission(@Param("roleId") roleId: string, @Param("permissionId") permissionId: string) {
    return { data: await this.service.linkPermission(roleId, permissionId) };
  }

  @Delete("roles/:roleId/permissions/:permissionId")
  @HttpCode(200)
  async unlinkPermission(@Param("roleId") roleId: string, @Param("permissionId") permissionId: string) {
    return { data: await this.service.unlinkPermission(roleId, permissionId) };
  }
}
