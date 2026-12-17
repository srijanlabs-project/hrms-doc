import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddExemptionDto, CreateGeoFenceDto, SetAssignmentsDto, SetGeofenceModeDto, UpdateGeoFenceDto } from "./dto/geofence.dto";
import { GeofenceService } from "./geofence.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Static routes are declared before `:id` routes so they aren't shadowed. */
@Roles("org_admin", "hr_ops")
@Controller("attendance/geofences")
export class GeofenceController {
  constructor(private readonly service: GeofenceService) {}

  @Get("policy")
  async getPolicy() {
    return { data: await this.service.getMode() };
  }

  @Put("policy")
  @HttpCode(200)
  async setPolicy(@Body() dto: SetGeofenceModeDto) {
    return { data: await this.service.setMode(dto.mode) };
  }

  @Get("exemptions")
  async listExemptions() {
    return { data: await this.service.listExemptions() };
  }

  @Post("exemptions")
  @HttpCode(200)
  async addExemption(@Body() dto: AddExemptionDto) {
    return { data: await this.service.addExemption(dto) };
  }

  @Delete("exemptions/:employeeId")
  @HttpCode(200)
  async removeExemption(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    return { data: await this.service.removeExemption(employeeId) };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateGeoFenceDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Patch(":id")
  async update(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateGeoFenceDto) {
    return { data: await this.service.update(id, dto) };
  }

  @Get(":id/assignments")
  async getAssignments(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.getAssignments(id) };
  }

  @Put(":id/assignments")
  @HttpCode(200)
  async setAssignments(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: SetAssignmentsDto) {
    return { data: await this.service.setAssignments(id, dto) };
  }
}
