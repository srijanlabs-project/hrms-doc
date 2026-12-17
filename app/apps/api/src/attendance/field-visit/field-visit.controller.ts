import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { EndFieldVisitDto, StartFieldVisitDto } from "./field-visit.dto";
import { FieldVisitService } from "./field-visit.service";

import { StrictIsoDatePipe } from "../../common/pipes/strict-pipes";
/** HTTP only — no business logic. */
@Controller("attendance/field-visits")
export class FieldVisitController {
  constructor(private readonly service: FieldVisitService) {}

  @Post()
  @HttpCode(201)
  async start(@Body() dto: StartFieldVisitDto) {
    return { data: await this.service.start(dto) };
  }

  @Post(":id/check-out")
  @HttpCode(200)
  async end(@Param("id", ParseUUIDPipe) id: string, @Body() dto: EndFieldVisitDto) {
    return { data: await this.service.end(id, dto) };
  }

  @Get("my")
  async mine() {
    return { data: await this.service.listMine() };
  }

  @Get("team")
  async team(@Query("date", new StrictIsoDatePipe({ field: "date", optional: true })) date?: string) {
    return { data: await this.service.listTeam(date) };
  }
}
