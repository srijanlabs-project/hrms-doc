import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, UseInterceptors } from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";
import { Public } from "../../auth/decorators/public.decorator";
import { Roles } from "../../auth/decorators/roles.decorator";
import { BiometricDeviceService } from "./biometric-device.service";
import { BiometricIngestService } from "./biometric-ingest.service";
import { CreateBiometricDeviceDto, UpdateBiometricDeviceDto } from "./dto/biometric-device.dto";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/** HTTP only. Admin device registry — org_admin / hr_ops. */
@Roles("org_admin", "hr_ops")
@Controller("attendance/biometric/devices")
export class BiometricDeviceController {
  constructor(private readonly service: BiometricDeviceService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateBiometricDeviceDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Get("events")
  async events(@Query("deviceId", new StrictUuidPipe({ field: "deviceId", optional: true })) deviceId?: string, @Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    return { data: await this.service.listEvents({ deviceId, status }) };
  }

  @Patch(":id")
  async update(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateBiometricDeviceDto) {
    return { data: await this.service.update(id, dto) };
  }

  @Post(":id/rotate-secret")
  @HttpCode(200)
  async rotate(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.rotateSecret(id) };
  }
}

/**
 * The URL a terminal POSTs to. Public (no user session) — authenticated by
 * the per-device secret, supplied as `?key=` (terminals can't always set
 * headers) or `X-Device-Secret`. AnyFilesInterceptor swallows the photo part
 * of Hikvision's multipart pushes; we only need the JSON text field.
 */
@Public()
@Controller("attendance/biometric/ingest")
export class BiometricIngestController {
  constructor(private readonly ingestService: BiometricIngestService) {}

  @Post(":tenantCode/:deviceId")
  @HttpCode(200)
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: 1_000_000, fieldSize: 100_000, files: 2, fields: 50, parts: 60 } }))
  async ingest(
    @Param("tenantCode") tenantCode: string,
    // Deliberately no pipe: a malformed id must get the same uniform 401 as every other bad credential.
    @Param("deviceId") deviceId: string,
    // `key` can arrive as an array/object (`?key[a]=b`); it is validated as a plain string inside the service.
    @Query("key") key: unknown,
    @Headers("x-device-secret") headerSecret: unknown,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const result = await this.ingestService.ingest(tenantCode, deviceId, key ?? headerSecret, body, req.ip);
    return { data: result };
  }
}
