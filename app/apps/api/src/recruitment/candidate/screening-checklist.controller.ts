import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddScreeningItemDto } from "./dto/add-screening-item.dto";
import { ScreeningChecklistService } from "./screening-checklist.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** "Screening" catalog gap closure — HTTP only, no business logic. */
@Controller("recruitment/applications")
@Roles("org_admin", "hr_ops")
export class ScreeningChecklistController {
  constructor(private readonly service: ScreeningChecklistService) {}

  @Get(":id/screening-items")
  async list(@Param("id", new StrictUuidPipe()) applicationId: string) {
    const data = await this.service.listForApplication(applicationId);
    return { data };
  }

  @Post(":id/screening-items")
  @HttpCode(201)
  async add(@Param("id", new StrictUuidPipe()) applicationId: string, @Body() dto: AddScreeningItemDto) {
    const data = await this.service.addItem(applicationId, dto.label);
    return { data };
  }

  @Post("screening-items/:itemId/complete")
  @HttpCode(200)
  async complete(@Param("itemId", new StrictUuidPipe({ field: "itemId" })) itemId: string) {
    const data = await this.service.completeItem(itemId);
    return { data };
  }
}
