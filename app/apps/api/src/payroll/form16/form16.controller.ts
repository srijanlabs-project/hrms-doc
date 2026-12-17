import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { GenerateForm16Dto } from "./dto/generate-form16.dto";
import { Form16Service } from "./form16.service";

/** HTTP only — no business logic. HR generates for anyone; an employee can list/generate only their own. */
@Controller("payroll/form16")
export class Form16Controller {
  constructor(private readonly service: Form16Service) {}

  /** Financial years for which the caller has approved payroll (i.e. a Form 16 can be produced). */
  @Get("my")
  async listMine() {
    const data = await this.service.listMyYears();
    return { data };
  }

  /** Self-service: generates the caller's own Form 16 for a financial year. */
  @Post("my")
  @HttpCode(201)
  async generateMine(@Body() dto: GenerateForm16Dto) {
    const data = await this.service.generateForMe(dto.financialYear);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":employeeId")
  @HttpCode(201)
  async generate(@Param("employeeId", ParseUUIDPipe) employeeId: string, @Body() dto: GenerateForm16Dto) {
    const data = await this.service.generate(employeeId, dto.financialYear);
    return { data };
  }
}
