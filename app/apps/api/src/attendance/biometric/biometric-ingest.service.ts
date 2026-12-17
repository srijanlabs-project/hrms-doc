import { timingSafeEqual } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { assertWithinLimit, rateLimitingDisabled } from "../../platform/rate-limit/attempt-limiter";
import { isStrictUuid } from "../../common/pipes/strict-pipes";
import { describeError } from "../../platform/security/log-mask";
import { AppError } from "../../platform/errors/app-error";
import { PunchRecorderService } from "../punch/punch-recorder.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { BiometricAdapterRegistry } from "./biometric-adapter.registry";
import { BiometricRepository } from "./biometric.repository";
import { hashDeviceSecret } from "./biometric-device.service";

/** Devices buffer events while offline, so old events are legitimate — but not arbitrarily old, and never from the future. */
const MAX_EVENT_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
/** A single push may carry at most this many events (devices batch while offline, but not unboundedly). */
export const MAX_EVENTS_PER_PUSH = 500;
const PUSHES_PER_DEVICE_PER_MINUTE = 120;
const PUSHES_PER_IP_PER_MINUTE = 600;
const ONE_MINUTE_MS = 60 * 1000;
/** Placeholder tenant id for unknown tenant codes, so the device lookup still runs and costs the same. */
const NIL_UUID = "00000000-0000-0000-0000-000000000000";
/** Hash compared against when the device does not exist, so wrong-secret and unknown-device take the same path. */
const DECOY_HASH = hashDeviceSecret("decoy-device-secret-never-issued");
const MAX_SECRET_LENGTH = 512;

/**
 * Constant-path secret check: always hashes the supplied secret and always runs timingSafeEqual, against the real
 * hash when the device exists and a fixed decoy otherwise. Returns true only for an existing device and a match.
 */
export function verifyDeviceSecret(secret: string, expectedHash: string | undefined): boolean {
  const given = Buffer.from(hashDeviceSecret(secret));
  const expected = Buffer.from(expectedHash ?? DECOY_HASH);
  const equal = given.length === expected.length && timingSafeEqual(given, expected);
  return equal && expectedHash !== undefined;
}

export interface IngestResult {
  received: number;
  processed: number;
  duplicates: number;
  unknownEmployees: number;
  errors: number;
  ignored: number;
}

export function unauthorizedDevice(): AppError {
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

  async ingest(tenantCode: string, deviceId: string, secret: unknown, body: unknown, ipAddress?: string): Promise<IngestResult> {
    // Shape first, before any DB or hash work: a non-UUID device id or a non-string / absurd secret is a plain 401.
    if (typeof tenantCode !== "string" || tenantCode.length === 0 || tenantCode.length > 64 || !isStrictUuid(deviceId)) throw unauthorizedDevice();
    if (typeof secret !== "string" || secret.length === 0 || secret.length > MAX_SECRET_LENGTH) throw unauthorizedDevice();
    if (!rateLimitingDisabled()) assertWithinLimit(`bio-ip:${ipAddress ?? "unknown"}`, PUSHES_PER_IP_PER_MINUTE, ONE_MINUTE_MS);

    // Unknown tenant, unknown device and wrong secret all follow the same path (tenant lookup, device lookup, hash
    // compare) so neither the response nor its timing says which one it was.
    const tenant = await this.repository.findTenantByCode(tenantCode);
    const tenantUsable = !!tenant && tenant.status === "active";
    const tenantId = tenantUsable ? tenant.id : NIL_UUID;
    const device = await this.repository.findDeviceById(tenantId, deviceId);
    const secretOk = verifyDeviceSecret(secret, device?.secretHash);
    if (!tenantUsable || !device || !device.isActive || !secretOk) throw unauthorizedDevice();
    if (!rateLimitingDisabled()) assertWithinLimit(`bio-dev:${device.id}`, PUSHES_PER_DEVICE_PER_MINUTE, ONE_MINUTE_MS);

    const adapter = this.registry.get(device.vendor);
    const result: IngestResult = { received: 0, processed: 0, duplicates: 0, unknownEmployees: 0, errors: 0, ignored: 0 };
    if (!adapter) {
      this.logger.error(`No adapter registered for vendor ${device.vendor} (device ${device.id})`);
      return result;
    }

    const parsed = adapter.parse(body);
    if (parsed.events.length > MAX_EVENTS_PER_PUSH) {
      throw new AppError({
        errorRef: "ERR-DEVICE-002",
        code: "DEVICE-002",
        category: "validation",
        severity: "low",
        httpStatus: 413,
        message: `A single push may contain at most ${MAX_EVENTS_PER_PUSH} events. Send smaller batches.`,
        retryable: false,
        tenantSafe: true,
      });
    }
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
        this.logger.error(`Biometric event failed (device ${device.id}): ${describeError(err)}`);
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
      this.logger.warn(`Could not log biometric event: ${describeError(err)}`);
    }
  }
}
