import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { PunchDto } from "./dto/punch.dto";
import { MobilePunchService } from "./mobile-punch.service";

import { StrictIsoDatePipe, StrictStringPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";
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
  async state(@Query("date", new StrictIsoDatePipe({ field: "date", optional: true })) date?: string) {
    return { data: await this.service.state(date) };
  }

  @Roles("org_admin", "hr_ops")
  @Get("punches")
  async listForReview(
    @Query("from", new StrictIsoDatePipe({ field: "from", optional: true })) from?: string,
    @Query("to", new StrictIsoDatePipe({ field: "to", optional: true })) to?: string,
    @Query("employeeId", new StrictUuidPipe({ field: "employeeId", optional: true })) employeeId?: string,
    @Query("flaggedOnly", new StrictStringPipe({ field: "flaggedOnly", optional: true, maxLength: 10 })) flaggedOnly?: string,
  ) {
    return { data: await this.service.listForReview({ from, to, employeeId, flaggedOnly: flaggedOnly === "true" }) };
  }
}
