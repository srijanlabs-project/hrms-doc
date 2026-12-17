import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AbacRuleService } from "./abac-rule.service";
import { CreateAbacRuleDto } from "./dto/create-abac-rule.dto";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Reference catalog, not an enforcement layer — see abac-rule.service.ts. */
@Roles("org_admin", "hr_ops")
@Controller("security/abac-rules")
export class AbacRuleController {
  constructor(private readonly service: AbacRuleService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateAbacRuleDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.remove(id);
  }
}
