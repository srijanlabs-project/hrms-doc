import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator";
import { CreateStatutoryLicenseDto } from "./dto/create-statutory-license.dto";
import { StatutoryLicenseService } from "./statutory-license.service";

/** HTTP only — no business logic. */
@Controller("compliance/statutory-licenses")
@Roles("org_admin", "hr_ops")
export class StatutoryLicenseController {
  constructor(private readonly service: StatutoryLicenseService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateStatutoryLicenseDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get("due-for-renewal")
  async listDueForRenewal() {
    const data = await this.service.listDueForRenewal();
    return { data };
  }
}
