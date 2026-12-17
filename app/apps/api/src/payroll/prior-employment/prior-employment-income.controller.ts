import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { UpsertPriorEmploymentIncomeDto } from "./dto/upsert-prior-employment-income.dto";
import { PriorEmploymentIncomeService } from "./prior-employment-income.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. org_admin/hr_ops only. */
@Controller("payroll/prior-employment-income")
@Roles("org_admin", "hr_ops")
export class PriorEmploymentIncomeController {
  constructor(private readonly service: PriorEmploymentIncomeService) {}

  @Get(":employeeId")
  async listForEmployee(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    return { data: await this.service.listForEmployee(employeeId) };
  }

  @Post(":employeeId")
  @HttpCode(201)
  async upsert(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: UpsertPriorEmploymentIncomeDto) {
    return { data: await this.service.upsert(employeeId, dto) };
  }
}
