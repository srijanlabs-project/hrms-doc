import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateReleaseRecordDto } from "./dto/create-release-record.dto";
import { ReleaseRecordService } from "./release-record.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin-logged deploy ledger. */
@Roles("org_admin", "hr_ops")
@Controller("ops/releases")
export class ReleaseRecordController {
  constructor(private readonly service: ReleaseRecordService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateReleaseRecordDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Post(":id/rollback")
  @HttpCode(200)
  async markRolledBack(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.markRolledBack(id) };
  }
}
