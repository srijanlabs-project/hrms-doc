import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, UseInterceptors } from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import { Public } from "../../auth/decorators/public.decorator";
import { Roles } from "../../auth/decorators/roles.decorator";
import { BiometricDeviceService } from "./biometric-device.service";
import { BiometricIngestService } from "./biometric-ingest.service";
import { CreateBiometricDeviceDto, UpdateBiometricDeviceDto } from "./dto/biometric-device.dto";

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
  async events(@Query("deviceId") deviceId?: string, @Query("status") status?: string) {
    return { data: await this.service.listEvents({ deviceId, status }) };
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateBiometricDeviceDto) {
    return { data: await this.service.update(id, dto) };
  }

  @Post(":id/rotate-secret")
  @HttpCode(200)
  async rotate(@Param("id") id: string) {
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
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: 1_000_000, files: 2, fields: 50, parts: 60 } }))
  async ingest(
    @Param("tenantCode") tenantCode: string,
    @Param("deviceId") deviceId: string,
    @Query("key") key: string | undefined,
    @Headers("x-device-secret") headerSecret: string | undefined,
    @Body() body: unknown,
  ) {
    const result = await this.ingestService.ingest(tenantCode, deviceId, key ?? headerSecret, body);
    return { data: result };
  }
}
