import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { AttendanceService } from "./attendance.service";
import { MarkAttendanceDto } from "./dto/mark-attendance.dto";
import { QrCheckInDto } from "./dto/qr-check-in.dto";

import { StrictIsoDatePipe } from "../common/pipes/strict-pipes";
/** HTTP only — no business logic. Spec: 08-submodule-specifications/07-workforce-management/01-attendance.md */
@Controller("attendance")
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Post("mark")
  @HttpCode(200)
  async mark(@Body() dto: MarkAttendanceDto) {
    const data = await this.service.mark(dto);
    return { data };
  }

  @Get("my")
  async listMine(@Query("from", new StrictIsoDatePipe({ field: "from", optional: true })) from?: string, @Query("to", new StrictIsoDatePipe({ field: "to", optional: true })) to?: string) {
    const data = await this.service.listMine(from, to);
    return { data };
  }

  @Get("team")
  async listTeam(@Query("date", new StrictIsoDatePipe({ field: "date", optional: true })) date?: string) {
    const data = await this.service.listTeamForDate(date);
    return { data };
  }

  @Post("qr-check-in")
  @HttpCode(200)
  async checkInViaQr(@Body() dto: QrCheckInDto) {
    const data = await this.service.checkInViaQr(dto);
    return { data };
  }
}
