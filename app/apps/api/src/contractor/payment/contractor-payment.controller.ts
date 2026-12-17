import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateContractorPaymentDto } from "./dto/create-contractor-payment.dto";
import { ContractorPaymentService } from "./contractor-payment.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. org_admin/hr_ops only, matching the rest of the Contractor module. */
@Controller("contractor/payments")
@Roles("org_admin", "hr_ops")
export class ContractorPaymentController {
  constructor(private readonly service: ContractorPaymentService) {}

  @Get()
  async listAll() {
    return { data: await this.service.listAll() };
  }

  @Get("worker/:externalWorkerId")
  async listForWorker(@Param("externalWorkerId", new StrictUuidPipe({ field: "externalWorkerId" })) externalWorkerId: string) {
    return { data: await this.service.listForWorker(externalWorkerId) };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateContractorPaymentDto) {
    return { data: await this.service.create(dto) };
  }

  @Post(":id/mark-paid")
  @HttpCode(200)
  async markPaid(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.markPaid(id) };
  }
}
