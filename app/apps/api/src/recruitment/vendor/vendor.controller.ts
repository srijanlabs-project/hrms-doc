import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateVendorDto } from "./dto/create-vendor.dto";
import { VendorService } from "./vendor.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. */
@Controller("recruitment/vendors")
@Roles("org_admin", "hr_ops")
export class VendorController {
  constructor(private readonly service: VendorService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Get("active")
  async listActive() {
    const data = await this.service.listActive();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateVendorDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/deactivate")
  @HttpCode(200)
  async deactivate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.deactivate(id);
    return { data };
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  async reactivate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.reactivate(id);
    return { data };
  }
}
