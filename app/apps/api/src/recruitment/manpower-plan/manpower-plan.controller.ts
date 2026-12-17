import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateManpowerPlanDto } from "./dto/create-manpower-plan.dto";
import { ManpowerPlanService } from "./manpower-plan.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/06-recruitment-and-ats/01-manpower-planning.md */
@Controller("recruitment/manpower-plans")
@Roles("org_admin", "hr_ops")
export class ManpowerPlanController {
  constructor(private readonly service: ManpowerPlanService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateManpowerPlanDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.approve(id);
    return { data };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.reject(id);
    return { data };
  }
}
