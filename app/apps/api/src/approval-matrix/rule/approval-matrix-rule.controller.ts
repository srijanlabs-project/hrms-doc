import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ApprovalMatrixRuleService } from "./approval-matrix-rule.service";
import { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";

/** HTTP only — no business logic. */
@Controller("approval-matrix/rules")
@Roles("org_admin", "hr_ops")
export class ApprovalMatrixRuleController {
  constructor(private readonly service: ApprovalMatrixRuleService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  async create(@Body() dto: CreateApprovalMatrixRuleDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const data = await this.service.get(id);
    return { data };
  }
}
