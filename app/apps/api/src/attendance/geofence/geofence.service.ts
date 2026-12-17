import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { AddExemptionDto, CreateGeoFenceDto, SetAssignmentsDto, UpdateGeoFenceDto } from "./dto/geofence.dto";
import type { GeofenceMode } from "./geo";
import { GeofenceRepository } from "./geofence.repository";

/** Admin management of work-site fences, who may punch where, and the tenant-wide Enforce/Warn/Off policy. */
@Injectable()
export class GeofenceService {
  constructor(
    private readonly repository: GeofenceRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  create(dto: CreateGeoFenceDto) {
    return this.repository.create(this.tenantId(), dto);
  }

  async update(id: string, dto: UpdateGeoFenceDto) {
    const tenantId = this.tenantId();
    await this.requireFence(tenantId, id);
    return this.repository.update(tenantId, id, dto);
  }

  list() {
    return this.repository.findAll(this.tenantId());
  }

  async setAssignments(id: string, dto: SetAssignmentsDto) {
    const tenantId = this.tenantId();
    await this.requireFence(tenantId, id);
    await this.repository.replaceAssignments(tenantId, id, [...new Set(dto.employeeIds)]);
    return { geoFenceId: id, employeeIds: await this.repository.findAssignedEmployeeIds(tenantId, id) };
  }

  async getAssignments(id: string) {
    const tenantId = this.tenantId();
    await this.requireFence(tenantId, id);
    return { geoFenceId: id, employeeIds: await this.repository.findAssignedEmployeeIds(tenantId, id) };
  }

  async getMode() {
    return { mode: await this.repository.getMode(this.tenantId()) };
  }

  async setMode(mode: GeofenceMode) {
    await this.repository.setMode(this.tenantId(), mode);
    return { mode };
  }

  listExemptions() {
    return this.repository.listExemptions(this.tenantId());
  }

  addExemption(dto: AddExemptionDto) {
    return this.repository.addExemption(this.tenantId(), dto.employeeId, dto.reason);
  }

  async removeExemption(employeeId: string) {
    const removed = await this.repository.removeExemption(this.tenantId(), employeeId);
    if (removed === 0) throw new NotFoundAppError("OBJ-GEOFENCE-EXEMPTION", "That employee has no geofence exemption.");
    return { removed: true };
  }

  private async requireFence(tenantId: string, id: string) {
    const fence = await this.repository.findById(tenantId, id);
    if (!fence) throw new NotFoundAppError("OBJ-GEOFENCE", "Geofence not found.");
    return fence;
  }

  private tenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) throw new AuthenticationAppError(this.requestContext.correlationId);
    return tenantId;
  }
}
