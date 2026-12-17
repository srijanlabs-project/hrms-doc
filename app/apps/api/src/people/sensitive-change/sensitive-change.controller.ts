import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { DecideSensitiveChangeDto } from "./dto/decide-sensitive-change.dto";
import { SensitiveChangeService } from "./sensitive-change.service";

/** HTTP only — no business logic. Admin queue for employee-initiated edits to PAN, tax residency and current state. */
@Roles("org_admin", "hr_ops")
@Controller("people/sensitive-change-requests")
export class SensitiveChangeController {
  constructor(private readonly service: SensitiveChangeService) {}

  @Get("pending")
  async listPending() {
    return { data: await this.service.listPending() };
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideSensitiveChangeDto) {
    return { data: await this.service.decide(id, "Approved", dto.note) };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideSensitiveChangeDto) {
    return { data: await this.service.decide(id, "Rejected", dto.note) };
  }
}
