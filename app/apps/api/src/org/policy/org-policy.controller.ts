import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AcknowledgeOrgPolicyDto } from "./dto/acknowledge-org-policy.dto";
import { CreateOrgPolicyDto } from "./dto/create-org-policy.dto";
import { OrgPolicyService } from "./org-policy.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Wave 1 Org Management deepening (organization policies — no dedicated spec). */
@Controller("org/policies")
export class OrgPolicyController {
  constructor(private readonly service: OrgPolicyService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateOrgPolicyDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/archive")
  @HttpCode(200)
  async archive(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.archive(id);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/publish")
  @HttpCode(200)
  async publish(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.publish(id);
    return { data };
  }

  @Post(":id/acknowledge")
  @HttpCode(201)
  async acknowledge(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AcknowledgeOrgPolicyDto) {
    const data = await this.service.acknowledge(id, dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Get(":id/acknowledgments")
  async listAcknowledgments(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.listAcknowledgments(id);
    return { data };
  }
}
