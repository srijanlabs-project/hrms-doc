import { Body, Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { RequiresPermission } from "../../auth/decorators/requires-permission.decorator";
import { ProvisionLoginDto } from "./dto/provision-login.dto";
import { UpdateRolesDto } from "./dto/update-roles.dto";
import { UserAccessService } from "./user-access.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin-gated: granting sign-in access and changing roles are both privilege operations. hr_ops may enter, but the service restricts admin-tier roles (org_admin, hr_ops) to org_admin callers and blocks self-changes. */
@Roles("org_admin", "hr_ops")
@Controller("people/user-access")
export class UserAccessController {
  constructor(private readonly service: UserAccessService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  /** Built-in roles + custom roles from the role catalog, flagged admin tier or not. */
  @Get("assignable-roles")
  async assignableRoles() {
    const data = await this.service.listAssignableRoles();
    return { data };
  }

  @Post("provision-missing")
  @HttpCode(200)
  async provisionMissing(@Body() dto: ProvisionLoginDto) {
    const data = await this.service.provisionMissing(dto.roles);
    return { data };
  }

  @Post("employees/:employeeId")
  @HttpCode(201)
  async provisionOne(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: ProvisionLoginDto) {
    const data = await this.service.provisionOne(employeeId, dto.roles);
    return { data };
  }

  @Patch("users/:userId/roles")
  @RequiresPermission("user.roles.change")
  @HttpCode(200)
  async updateRoles(@Param("userId", new StrictUuidPipe({ field: "userId" })) userId: string, @Body() dto: UpdateRolesDto) {
    const data = await this.service.updateRoles(userId, dto.roles);
    return { data };
  }
}
