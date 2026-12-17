import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ContractorContractService } from "./contractor-contract.service";
import { CreateContractorContractDto } from "./dto/create-contractor-contract.dto";
import { UpdateContractorContractDto } from "./dto/update-contractor-contract.dto";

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

  @Get()
  async listAll(@Query("externalWorkerId", new StrictUuidPipe({ optional: true, field: "externalWorkerId" })) externalWorkerId?: string) {
    const data = await this.service.listAll(externalWorkerId);
    return { data };
  }

  @Patch(":id")
  async update(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateContractorContractDto) {
    const data = await this.service.update(id, dto);
    return { data };
  }

  @Post(":id/terminate")
  @HttpCode(200)
  async terminate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.terminate(id);
    return { data };
  }

  @Get("worker/:externalWorkerId")
  async listForWorker(@Param("externalWorkerId", new StrictUuidPipe({ field: "externalWorkerId" })) externalWorkerId: string) {
    const data = await this.service.listForWorker(externalWorkerId);
    return { data };
  }
}
