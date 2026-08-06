import { Body, Controller, Get, HttpCode, Put } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { UpdateTenantBrandingDto } from "./dto/update-tenant-branding.dto";
import { TenantBrandingService } from "./tenant-branding.service";

/** HTTP only — no business logic. Logo/favicon are uploaded via POST /files first, then referenced here by id. */
@Controller("administration/branding")
export class TenantBrandingController {
  constructor(private readonly service: TenantBrandingService) {}

  @Get()
  async get() {
    const data = await this.service.get();
    return { data };
  }

  @Put()
  @HttpCode(200)
  @Roles("org_admin")
  async update(@Body() dto: UpdateTenantBrandingDto) {
    const data = await this.service.update(dto);
    return { data };
  }
}
