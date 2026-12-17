import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { AddAgendaItemDto } from "./dto/add-agenda-item.dto";
import { AddCheckInNotesDto } from "./dto/add-checkin-notes.dto";
import { CreateCheckInDto } from "./dto/create-checkin.dto";
import { CheckInService } from "./checkin.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: docs/03-module-specifications/11-performance-management.md */
@Controller("performance/check-ins")
export class CheckInController {
  constructor(private readonly service: CheckInService) {}

  @Get("mine")
  async listMine() {
    const data = await this.service.listMine();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateCheckInDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/manager-notes")
  @HttpCode(200)
  async addManagerNotes(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddCheckInNotesDto) {
    const data = await this.service.addManagerNotes(id, dto.notes);
    return { data };
  }

  @Post(":id/employee-notes")
  @HttpCode(200)
  async addEmployeeNotes(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddCheckInNotesDto) {
    const data = await this.service.addEmployeeNotes(id, dto.notes);
    return { data };
  }

  @Post(":id/complete")
  @HttpCode(200)
  async complete(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.complete(id);
    return { data };
  }

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.cancel(id);
    return { data };
  }

  @Get(":id/agenda-items")
  async listAgendaItems(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.listAgendaItems(id);
    return { data };
  }

  @Post(":id/agenda-items")
  @HttpCode(201)
  async addAgendaItem(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddAgendaItemDto) {
    const data = await this.service.addAgendaItem(id, dto);
    return { data };
  }

  @Post("agenda-items/:itemId/discussed")
  @HttpCode(200)
  async markAgendaItemDiscussed(@Param("itemId", new StrictUuidPipe({ field: "itemId" })) itemId: string) {
    const data = await this.service.markAgendaItemDiscussed(itemId);
    return { data };
  }
}
