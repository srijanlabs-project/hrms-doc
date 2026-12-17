import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { RegisterDeviceDto } from "./dto/register-device.dto";
import { MobileService } from "./mobile.service";

import { StrictStringPipe } from "../common/pipes/strict-pipes";
/** HTTP only — no business logic. The mobile app's own entry points; everything else it calls is the existing REST API. */
@Controller("mobile")
export class MobileController {
  constructor(private readonly service: MobileService) {}

  /** Who am I, what can I do, and the state the home screen needs — in one round trip. */
  @Get("bootstrap")
  async bootstrap() {
    return { data: await this.service.bootstrap() };
  }

  /** Cheap, poll-friendly: new notifications since `since`, plus badge counts. */
  @Get("sync")
  async sync(@Query("since", new StrictStringPipe({ field: "since", optional: true, maxLength: 40 })) since?: string, @Query("installId", new StrictStringPipe({ field: "installId", optional: true, maxLength: 100 })) installId?: string) {
    return { data: await this.service.sync(since, installId) };
  }

  @Post("devices")
  @HttpCode(200)
  async registerDevice(@Body() dto: RegisterDeviceDto) {
    return { data: await this.service.registerDevice(dto) };
  }

  @Get("devices")
  async myDevices() {
    return { data: await this.service.listMyDevices() };
  }
}
