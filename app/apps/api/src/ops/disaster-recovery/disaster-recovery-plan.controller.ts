import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateDisasterRecoveryPlanDto } from "./dto/create-disaster-recovery-plan.dto";
import { DisasterRecoveryPlanService } from "./disaster-recovery-plan.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** "Disaster-recovery readiness" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin", "hr_ops")
@Controller("ops/disaster-recovery-plans")
export class DisasterRecoveryPlanController {
  constructor(private readonly service: DisasterRecoveryPlanService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateDisasterRecoveryPlanDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Post(":id/activate")
  @HttpCode(200)
  async activate(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.activate(id) };
  }

  @Post(":id/record-test")
  @HttpCode(200)
  async recordTest(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.recordTest(id) };
  }
}
