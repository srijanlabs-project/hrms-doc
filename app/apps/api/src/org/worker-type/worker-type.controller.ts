import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateWorkerTypeDto } from "./dto/create-worker-type.dto";
import { WorkerTypeService } from "./worker-type.service";

/** HTTP only — no business logic. */
@Controller("org/worker-types")
export class WorkerTypeController {
  constructor(private readonly service: WorkerTypeService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateWorkerTypeDto) {
    const data = await this.service.create(dto);
    return { data };
  }
}
