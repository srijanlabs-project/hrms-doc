import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddClaimsToBatchDto } from "./dto/add-claims-to-batch.dto";
import { CreateReimbursementBatchDto } from "./dto/create-reimbursement-batch.dto";
import { ReimbursementBatchService } from "./reimbursement-batch.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** "Payroll-integrated reimbursement payout batching" catalog gap closure. HTTP only — no business logic. */
@Controller("expense/reimbursement-batches")
@Roles("org_admin", "hr_ops")
export class ReimbursementBatchController {
  constructor(private readonly service: ReimbursementBatchService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateReimbursementBatchDto) {
    return { data: await this.service.create(dto.periodLabel) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Post(":id/claims")
  @HttpCode(200)
  async addClaims(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddClaimsToBatchDto) {
    return { data: await this.service.addClaims(id, dto.claimIds) };
  }

  @Post(":id/process")
  @HttpCode(200)
  async process(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.process(id) };
  }

  @Post(":id/pay")
  @HttpCode(200)
  async pay(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.pay(id) };
  }
}
