import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { GenerateForm16Dto } from "./dto/generate-form16.dto";
import { Form16Service } from "./form16.service";

/** HTTP only — no business logic. Admin-generated per financial year. */
@Roles("org_admin", "hr_ops")
@Controller("payroll/form16")
export class Form16Controller {
  constructor(private readonly service: Form16Service) {}

  @Post(":employeeId")
  @HttpCode(201)
  async generate(@Param("employeeId") employeeId: string, @Body() dto: GenerateForm16Dto) {
    const data = await this.service.generate(employeeId, dto.financialYear);
    return { data };
  }
}
