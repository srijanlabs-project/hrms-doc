import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { RequiresPermission } from "../../auth/decorators/requires-permission.decorator";
import { CreateRequisitionDto } from "./dto/create-requisition.dto";
import { RequisitionService } from "./requisition.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/06-recruitment-and-ats/02-requisitions.md */
@Controller("recruitment/requisitions")
@Roles("org_admin", "hr_ops")
export class RequisitionController {
  constructor(private readonly service: RequisitionService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Get("pending-for-me")
  @Roles("org_admin", "hr_ops", "manager")
  async listPendingForMe() {
    const data = await this.service.listPendingForMe();
    return { data };
  }

  @Get(":id")
  async getById(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.getById(id);
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateRequisitionDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/approve")
  @RequiresPermission("recruitment.requisition.approve")
  @HttpCode(200)
  @Roles("org_admin", "hr_ops", "manager")
  async approve(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.approve(id);
    return { data };
  }

  @Post(":id/publish")
  @HttpCode(200)
  async publish(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.publish(id);
    return { data };
  }

  @Post(":id/close")
  @HttpCode(200)
  async close(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.close(id);
    return { data };
  }
}
