import { timingSafeEqual } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { AppError } from "../../platform/errors/app-error";
import { PunchRecorderService } from "../punch/punch-recorder.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { BiometricAdapterRegistry } from "./biometric-adapter.registry";
import { BiometricRepository } from "./biometric.repository";
import { hashDeviceSecret } from "./biometric-device.service";

/** Devices buffer events while offline, so old events are legitimate — but not arbitrarily old, and never from the future. */
const MAX_EVENT_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface IngestResult {
  received: number;
  processed: number;
  duplicates: number;
  unknownEmployees: number;
  errors: number;
  ignored: number;
}

function unauthorizedDevice(): AppError {
  // One message for every failure mode so the endpoint can't be used to probe which tenants/devices exist.
  return new AppError({
    errorRef: "ERR-DEVICE-001",
    code: "DEVICE-001",
    category: "authentication",
    severity: "high",
    httpStatus: 401,
    message: "Device not authorised.",
    retryable: false,
    tenantSafe: true,
  });
}

/**
 * Receives device pushes (unauthenticated by user session — authenticated by
 * a per-device secret) and turns them into punches via the shared recorder.
 * Every event is logged to BiometricEvent first (idempotent on
 * device+employee+time), so a retry-happy device can't double-punch and
 * nothing a device sends is silently dropped.
 */
@Injectable()
export class BiometricIngestService {
  private readonly logger = new Logger(BiometricIngestService.name);

  constructor(
    private readonly repository: BiometricRepository,
    private readonly registry: BiometricAdapterRegistry,
    private readonly recorder: PunchRecorderService,
    private readonly employees: EmployeeRepository,
  ) {}

  async ingest(tenantCode: string, deviceId: string, secret: string | undefined, body: unknown): Promise<IngestResult> {
    const tenant = await this.repository.findTenantByCode(tenantCode);
    if (!tenant || tenant.status !== "active" || !secret) throw unauthorizedDevice();
    const tenantId = tenant.id;

    const device = await this.repository.findDeviceById(tenantId, deviceId);
    if (!device || !device.isActive) throw unauthorizedDevice();
    const given = Buffer.from(hashDeviceSecret(secret));
    const expected = Buffer.from(device.secretHash);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorizedDevice();

    const adapter = this.registry.get(device.vendor);
    const result: IngestResult = { received: 0, processed: 0, duplicates: 0, unknownEmployees: 0, errors: 0, ignored: 0 };
    if (!adapter) {
      this.logger.error(`No adapter registered for vendor ${device.vendor} (device ${device.id})`);
      return result;
    }

    const parsed = adapter.parse(body);
    result.ignored = parsed.ignored;
    const now = Date.now();

    for (const event of parsed.events) {
      result.received++;
      const age = now - event.eventTime.getTime();
      if (age > MAX_EVENT_AGE_MS || age < -MAX_CLOCK_SKEW_MS) {
        await this.log(tenantId, device.id, event, "Error", "Event time is outside the accepted window (check the device clock).");
        result.errors++;
        continue;
      }

      if (await this.repository.findEvent(tenantId, device.id, event.employeeNo, event.eventTime)) {
        result.duplicates++;
        continue;
      }

      try {
        const employee = await this.employees.findByEmployeeCode(tenantId, event.employeeNo);
        if (!employee) {
          await this.log(tenantId, device.id, event, "UnknownEmployee", `No employee with code ${event.employeeNo}.`);
          result.unknownEmployees++;
          continue;
        }

        const direction =
          event.direction ?? (device.defaultDirection === "In" || device.defaultDirection === "Out" ? device.defaultDirection : "Auto");
        const { punch, deduplicated } = await this.recorder.record(tenantId, employee.id, {
          at: event.eventTime,
          direction,
          source: "Biometric",
          geoFenceId: device.geoFenceId,
          // The terminal is physically in the office, so the punch is inherently "at the site".
          withinFence: device.geoFenceId ? true : null,
          deviceRef: device.id,
          verifyMode: event.verifyMode,
        });
        await this.log(tenantId, device.id, event, deduplicated ? "Duplicate" : "Processed", undefined, punch.id);
        deduplicated ? result.duplicates++ : result.processed++;
      } catch (err) {
        this.logger.error(`Biometric event failed (device ${device.id}, employee ${event.employeeNo}): ${String(err)}`);
        await this.log(tenantId, device.id, event, "Error", "Could not be processed.");
        result.errors++;
      }
    }

    await this.repository.touchDevice(tenantId, device.id, new Date());
    return result;
  }

  private async log(
    tenantId: string,
    deviceId: string,
    event: { employeeNo: string; eventTime: Date; verifyMode?: string; raw: unknown },
    status: string,
    detail?: string,
    punchId?: string,
  ) {
    try {
      await this.repository.createEvent(tenantId, {
        deviceId,
        employeeNo: event.employeeNo,
        eventTime: event.eventTime,
        verifyMode: event.verifyMode,
        status,
        detail,
        punchId,
        raw: event.raw as object,
      });
    } catch (err) {
      // A unique-constraint race with a concurrent identical push is fine; anything else is worth knowing about.
      this.logger.warn(`Could not log biometric event: ${String(err)}`);
    }
  }
}
