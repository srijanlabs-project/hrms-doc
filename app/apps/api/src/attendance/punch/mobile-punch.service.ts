import { Injectable, Logger } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { ValidationAppError } from "../../platform/errors/errors";
import { localDateString, localDayRange } from "../attendance-time";
import { evaluateGeofence } from "../geofence/geo";
import { GeofenceRepository } from "../geofence/geofence.repository";
import { AttendancePunchRepository } from "./attendance-punch.repository";
import type { PunchDto } from "./dto/punch.dto";
import { PunchRecorderService } from "./punch-recorder.service";

/** Phone punches: server-side geofence check, then the shared recorder. Server time is authoritative — the phone's clock is never used. */
@Injectable()
export class MobilePunchService {
  private readonly logger = new Logger(MobilePunchService.name);

  constructor(
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly geofences: GeofenceRepository,
    private readonly punches: AttendancePunchRepository,
    private readonly recorder: PunchRecorderService,
  ) {}

  async punch(dto: PunchDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const [mode, exempt, fences] = await Promise.all([
      this.geofences.getMode(tenantId),
      this.geofences.isExempt(tenantId, employee.id),
      this.geofences.findApplicableForEmployee(tenantId, employee.id),
    ]);

    const evaluation = evaluateGeofence({
      mode,
      exempt,
      fences,
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracyMeters: dto.accuracyMeters,
      mockLocation: dto.mockLocation,
    });

    if (!evaluation.allowed) {
      this.logger.warn(`Rejected punch for employee ${employee.employeeCode}: ${evaluation.flags.join(",")}`);
      throw new ValidationAppError([
        { field: "location", code: evaluation.flags[0] ?? "GEOFENCE", message: evaluation.rejectionMessage ?? "Location check failed." },
      ]);
    }

    const { punch, deduplicated } = await this.recorder.record(tenantId, employee.id, {
      at: new Date(),
      direction: dto.direction ?? "Auto",
      source: "Mobile",
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracyMeters: dto.accuracyMeters,
      geoFenceId: evaluation.fenceId,
      withinFence: evaluation.withinFence,
      distanceMeters: evaluation.distanceMeters,
      flags: evaluation.flags,
      deviceRef: dto.installId,
    });

    return { punch, deduplicated, flags: evaluation.flags };
  }

  /** Everything the app's attendance screen needs in one call. */
  async state(dateString?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const now = new Date();
    const date = dateString ?? localDateString(now);
    const { start, end } = localDayRange(date);
    const [dayPunches, mode, exempt, fences] = await Promise.all([
      this.punches.findForEmployeeInRange(tenantId, employee.id, start, end),
      this.geofences.getMode(tenantId),
      this.geofences.isExempt(tenantId, employee.id),
      this.geofences.findApplicableForEmployee(tenantId, employee.id),
    ]);

    const firstIn = dayPunches.find((p) => p.direction === "In");
    const last = dayPunches[dayPunches.length - 1];
    const lastOut = [...dayPunches].reverse().find((p) => p.direction === "Out");
    return {
      date,
      serverTime: now.toISOString(),
      geofenceMode: mode,
      exempt,
      fences: fences.map((f) => ({ id: f.id, name: f.name, latitude: f.latitude, longitude: f.longitude, radiusMeters: f.radiusMeters })),
      nextDirection: last && last.direction === "In" ? "Out" : "In",
      firstIn: firstIn?.punchedAt ?? null,
      lastOut: lastOut?.punchedAt ?? null,
      punches: dayPunches.map((p) => ({
        id: p.id,
        punchedAt: p.punchedAt,
        direction: p.direction,
        source: p.source,
        withinFence: p.withinFence,
        flags: p.flags,
      })),
    };
  }

  /** HR review of punches (optionally only the flagged ones: outside-fence / mock-location under Warn mode). */
  async listForReview(opts: { from?: string; to?: string; employeeId?: string; flaggedOnly?: boolean }) {
    const { tenantId } = await this.currentEmployee.resolve();
    const today = localDateString(new Date());
    const { start } = localDayRange(opts.from ?? today);
    const { end } = localDayRange(opts.to ?? opts.from ?? today);
    return this.punches.findForTenantInRange(tenantId, start, end, { employeeId: opts.employeeId, flaggedOnly: opts.flaggedOnly });
  }
}
