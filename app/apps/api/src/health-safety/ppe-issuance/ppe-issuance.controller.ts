import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreatePpeIssuanceDto } from "./dto/create-ppe-issuance.dto";
import { PpeIssuanceService } from "./ppe-issuance.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: docs/03-module-specifications/22-health-safety-wellness.md */
@Controller("health-safety/ppe-issuances")
@Roles("org_admin", "hr_ops")
export class PpeIssuanceController {
  constructor(private readonly service: PpeIssuanceService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreatePpeIssuanceDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  async list(@Query("employeeId", new StrictUuidPipe({ field: "employeeId", optional: true })) employeeId?: string) {
    const data = employeeId ? await this.service.listForEmployee(employeeId) : await this.service.listAll();
    return { data };
  }

  @Post(":id/return")
  @HttpCode(200)
  async markReturned(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.markReturned(id);
    return { data };
  }
}
