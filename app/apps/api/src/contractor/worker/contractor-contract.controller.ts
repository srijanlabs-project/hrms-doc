import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ContractorContractService } from "./contractor-contract.service";
import { CreateContractorContractDto } from "./dto/create-contractor-contract.dto";

/** HTTP only — no business logic. "Contractor: contract document + expiry tracking" catalog gap closure, deepened with a real renewal history. */
@Roles("org_admin", "hr_ops")
@Controller("contractor/contracts")
export class ContractorContractController {
  constructor(private readonly service: ContractorContractService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateContractorContractDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get("worker/:externalWorkerId")
  async listForWorker(@Param("externalWorkerId") externalWorkerId: string) {
    const data = await this.service.listForWorker(externalWorkerId);
    return { data };
  }
}
