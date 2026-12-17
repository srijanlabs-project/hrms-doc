import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ApproveLoanAdvanceRequestDto } from "./dto/approve-loan-advance-request.dto";
import { CreateLoanAdvanceRequestDto } from "./dto/create-loan-advance-request.dto";
import { RejectLoanAdvanceRequestDto } from "./dto/reject-loan-advance-request.dto";
import { LoanAdvanceService } from "./loan-advance.service";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Payroll (E09) loans and advances. */
@Controller("payroll/loans")
export class LoanAdvanceController {
  constructor(private readonly service: LoanAdvanceService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateLoanAdvanceRequestDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get("mine")
  async listMine() {
    const data = await this.service.listMine();
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Get("all")
  async listAll(@Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    const data = await this.service.listAll(status);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: ApproveLoanAdvanceRequestDto) {
    const data = await this.service.approve(id, dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: RejectLoanAdvanceRequestDto) {
    const data = await this.service.reject(id, dto);
    return { data };
  }
}
