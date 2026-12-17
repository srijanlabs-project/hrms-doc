import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AttendanceQrTokenService } from "./attendance-qr-token.service";
import { StrictStringPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin-managed QR tokens, one per location/kiosk. */
@Controller("attendance/qr-tokens")
@Roles("org_admin", "hr_ops")
export class AttendanceQrTokenController {
  constructor(private readonly service: AttendanceQrTokenService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body("label", new StrictStringPipe({ field: "label", maxLength: 120 })) label: string) {
    const data = await this.service.create(label);
    return { data };
  }

  @Post(":id/deactivate")
  @HttpCode(200)
  async deactivate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.setActive(id, false);
    return { data };
  }
}
