import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateTpaProviderDto } from "./dto/create-tpa-provider.dto";
import { TpaProviderService } from "./tpa-provider.service";

/** "TPA integration/reference data" catalog gap closure. HTTP only — no business logic. */
@Controller("compensation-planning/insurance/tpa-providers")
@Roles("org_admin", "hr_ops")
export class TpaProviderController {
  constructor(private readonly service: TpaProviderService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateTpaProviderDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }
}
