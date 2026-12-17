import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreatePermissionDefinitionDto } from "./dto/create-permission-definition.dto";
import { CreateRoleDefinitionDto } from "./dto/create-role-definition.dto";
import { UpdatePermissionDefinitionDto } from "./dto/update-permission-definition.dto";
import { UpdateRoleDefinitionDto } from "./dto/update-role-definition.dto";
import { SUGGESTED_PERMISSIONS } from "./permission-catalog";
import { RoleCatalogService } from "./role-catalog.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Reads are open to hr_ops; every write is org_admin-only, since linking/deleting permissions here decides who passes @RequiresPermission() (payroll/leave approval) and deleting one switches that check off. Reference catalog, not an enforcement layer — see role-catalog.service.ts. */
@Roles("org_admin", "hr_ops")
@Controller("security/role-catalog")
export class RoleCatalogController {
  constructor(private readonly service: RoleCatalogService) {}

  @Roles("org_admin")
  @Post("permissions")
  @HttpCode(201)
  async createPermission(@Body() dto: CreatePermissionDefinitionDto) {
    return { data: await this.service.createPermission(dto) };
  }

  /** Documented list of the permission codes routes enforce with @RequiresPermission (see permission-catalog.ts) — offered as suggestions by the web Permissions page. */
  @Get("permission-suggestions")
  permissionSuggestions() {
    return { data: SUGGESTED_PERMISSIONS };
  }

  @Get("permissions")
  async listPermissions() {
    return { data: await this.service.listPermissions() };
  }

  @Roles("org_admin")
  @Patch("permissions/:permissionId")
  async updatePermission(@Param("permissionId", new StrictUuidPipe({ field: "permissionId" })) permissionId: string, @Body() dto: UpdatePermissionDefinitionDto) {
    return { data: await this.service.updatePermission(permissionId, dto) };
  }

  @Roles("org_admin")
  @Delete("permissions/:permissionId")
  @HttpCode(200)
  async deletePermission(@Param("permissionId", new StrictUuidPipe({ field: "permissionId" })) permissionId: string) {
    return { data: await this.service.deletePermission(permissionId) };
  }

  @Roles("org_admin")
  @Post("roles")
  @HttpCode(201)
  async createRole(@Body() dto: CreateRoleDefinitionDto) {
    return { data: await this.service.createRole(dto) };
  }

  @Get("roles")
  async listRoles() {
    return { data: await this.service.listRoles() };
  }

  @Roles("org_admin")
  @Patch("roles/:roleId")
  async updateRole(@Param("roleId", new StrictUuidPipe({ field: "roleId" })) roleId: string, @Body() dto: UpdateRoleDefinitionDto) {
    return { data: await this.service.updateRole(roleId, dto) };
  }

  @Roles("org_admin")
  @Delete("roles/:roleId")
  @HttpCode(200)
  async deleteRole(@Param("roleId", new StrictUuidPipe({ field: "roleId" })) roleId: string) {
    return { data: await this.service.deleteRole(roleId) };
  }

  @Roles("org_admin")
  @Post("roles/:roleId/permissions/:permissionId")
  @HttpCode(200)
  async linkPermission(@Param("roleId", new StrictUuidPipe({ field: "roleId" })) roleId: string, @Param("permissionId", new StrictUuidPipe({ field: "permissionId" })) permissionId: string) {
    return { data: await this.service.linkPermission(roleId, permissionId) };
  }

  @Roles("org_admin")
  @Delete("roles/:roleId/permissions/:permissionId")
  @HttpCode(200)
  async unlinkPermission(@Param("roleId", new StrictUuidPipe({ field: "roleId" })) roleId: string, @Param("permissionId", new StrictUuidPipe({ field: "permissionId" })) permissionId: string) {
    return { data: await this.service.unlinkPermission(roleId, permissionId) };
  }
}
