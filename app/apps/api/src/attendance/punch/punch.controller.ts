import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { PunchDto } from "./dto/punch.dto";
import { MobilePunchService } from "./mobile-punch.service";

/** HTTP only — no business logic. Mobile punch-in/out with server-side geofence enforcement. */
@Controller("attendance")
export class PunchController {
  constructor(private readonly service: MobilePunchService) {}

  @Post("punch")
  @HttpCode(200)
  async punch(@Body() dto: PunchDto) {
    return { data: await this.service.punch(dto) };
  }

  /** Today's punches, the next expected direction, and the fences that apply to the caller. */
  @Get("punch/state")
  async state(@Query("date") date?: string) {
    return { data: await this.service.state(date) };
  }

  @Roles("org_admin", "hr_ops")
  @Get("punches")
  async listForReview(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("employeeId") employeeId?: string,
    @Query("flaggedOnly") flaggedOnly?: string,
  ) {
    return { data: await this.service.listForReview({ from, to, employeeId, flaggedOnly: flaggedOnly === "true" }) };
  }
}
