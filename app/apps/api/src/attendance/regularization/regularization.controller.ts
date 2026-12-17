import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { CreateRegularizationDto, DecideRegularizationDto } from "./regularization.dto";
import { RegularizationService } from "./regularization.service";

import { StrictStringPipe } from "../../common/pipes/strict-pipes";
/** HTTP only — no business logic. Authorization (assigned approver / HR, never self) is enforced in the service. */
@Controller("attendance/regularizations")
export class RegularizationController {
  constructor(private readonly service: RegularizationService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateRegularizationDto) {
    return { data: await this.service.create(dto) };
  }

  @Get("my")
  async mine() {
    return { data: await this.service.listMine() };
  }

  @Get("team")
  async team(@Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    return { data: await this.service.listTeam(status) };
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideRegularizationDto) {
    return { data: await this.service.approve(id, dto.note) };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", ParseUUIDPipe) id: string, @Body() dto: DecideRegularizationDto) {
    return { data: await this.service.reject(id, dto.note) };
  }

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(@Param("id", ParseUUIDPipe) id: string) {
    return { data: await this.service.cancel(id) };
  }
}
