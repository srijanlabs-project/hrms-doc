import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreatePerquisiteValuationDto } from "./dto/create-perquisite-valuation.dto";
import { GenerateForm12BADto } from "./dto/generate-form12ba.dto";
import { Form12BAService } from "./form12ba.service";
import { PerquisiteValuationService } from "./perquisite-valuation.service";
import { StrictFinancialYearPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin-managed perquisite valuation records. */
@Roles("org_admin", "hr_ops")
@Controller("payroll/perquisite-valuations")
export class PerquisiteValuationController {
  constructor(
    private readonly service: PerquisiteValuationService,
    private readonly form12BAService: Form12BAService,
  ) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreatePerquisiteValuationDto) {
    return { data: await this.service.create(dto) };
  }

  @Get(":employeeId")
  async listForEmployeeInFy(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Query("financialYear", new StrictFinancialYearPipe()) financialYear: string) {
    return { data: await this.service.listForEmployeeInFy(employeeId, financialYear) };
  }

  @Post(":employeeId/form-12ba")
  @HttpCode(201)
  async generateForm12BA(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: GenerateForm12BADto) {
    return { data: await this.form12BAService.generate(employeeId, dto.financialYear) };
  }
}
