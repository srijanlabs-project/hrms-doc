import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ApprovalMatrixRuleService } from "./approval-matrix-rule.service";
import { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";
import { UpdateApprovalMatrixRuleDto } from "./dto/update-approval-matrix-rule.dto";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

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
  async get(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.get(id);
    return { data };
  }

  @Roles("org_admin")
  @Patch(":id")
  async update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateApprovalMatrixRuleDto) {
    const data = await this.service.update(id, dto);
    return { data };
  }

  @Roles("org_admin")
  @Delete(":id")
  @HttpCode(200)
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    const data = await this.service.remove(id);
    return { data };
  }
}
