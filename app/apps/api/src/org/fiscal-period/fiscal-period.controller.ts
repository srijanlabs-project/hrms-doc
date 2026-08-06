import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { GenerateFiscalPeriodsDto } from "./dto/generate-fiscal-periods.dto";
import { FiscalPeriodService } from "./fiscal-period.service";

/** HTTP only — no business logic. */
@Controller("org/fiscal-periods")
export class FiscalPeriodController {
  constructor(private readonly service: FiscalPeriodService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post("generate")
  @HttpCode(201)
  async generate(@Body() dto: GenerateFiscalPeriodsDto) {
    const data = await this.service.generate(dto);
    return { data };
  }
}
