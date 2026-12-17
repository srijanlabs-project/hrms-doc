import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { IsBoolean, IsString, Length } from "class-validator";
import { NotificationService } from "./notification.service";
import { StrictUuidPipe } from "../common/pipes/strict-pipes";

export class SetPreferenceDto {
  @IsString()
  @Length(1, 40)
  category!: string;

  @IsBoolean()
  enabled!: boolean;
}

@Controller("notifications")
export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  /** Per-category on/off switches (critical categories are listed but locked on). */
  @Get("preferences")
  async preferences() {
    return { data: await this.service.listPreferences() };
  }

  @Put("preferences")
  async setPreference(@Body() dto: SetPreferenceDto) {
    return { data: await this.service.setPreference(dto.category, dto.enabled) };
  }

  @Post(":id/read")
  @HttpCode(200)
  async markRead(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.markRead(id);
    return { data: { read: true } };
  }

  @Post("read-all")
  @HttpCode(200)
  async markAllRead() {
    await this.service.markAllRead();
    return { data: { read: true } };
  }
}
