import { Injectable } from "@nestjs/common";
import type { AttendancePunch } from "@prisma/client";
import { evaluateFlexCompliance } from "../../workforce/flex/flex-compliance";
import { FlexRepository } from "../../workforce/flex/flex.repository";
import { attendanceDayDate, localDateString, localDayRange, localTimeString } from "../attendance-time";
import { AttendanceRepository } from "../attendance.repository";
import { AttendancePunchRepository } from "./attendance-punch.repository";

export type PunchDirection = "In" | "Out";
export type PunchSource = "Mobile" | "Biometric" | "QR";
/** Max age of an offline-captured punch the server will still accept. */
export const OFFLINE_MAX_BACKDATE_MS = 24 * 60 * 60 * 1000;

export interface RecordPunchInput {
  at: Date;
  /** "Auto" toggles from the employee's last punch on the same calendar day. */
  direction: PunchDirection | "Auto";
  source: PunchSource;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  geoFenceId?: string | null;
  withinFence?: boolean | null;
  distanceMeters?: number | null;
  flags?: string[];
  deviceRef?: string | null;
  verifyMode?: string | null;
  deviceModel?: string | null;
  osVersion?: string | null;
  wifiBssid?: string | null;
  wifiSsid?: string | null;
  selfieFileId?: string | null;
  offlineCapturedAt?: Date | null;
}

export interface RecordPunchResult {
  punch: AttendancePunch;
  /** True when this was a repeat scan/tap inside the debounce window — nothing new was written. */
  deduplicated: boolean;
}

/** Repeat scans inside this window (double-tap, face scanned twice) collapse into the first one. */
export const DEBOUNCE_SECONDS = 60;
/** A completed day shorter than this counts as a half day (first in → last out). */
export const HALF_DAY_HOURS = 4;

/**
 * The one place every capture channel (phone, biometric terminal) writes a
 * punch. Keeping direction logic, de-duplication and the AttendanceDay
 * roll-up here means a face-scan at the gate and a phone punch behave
 * identically, and payroll — which only ever reads AttendanceDay — needs no
 * changes. Takes an explicit tenantId (no request context) because device
 * pushes arrive unauthenticated-by-session.
 */
@Injectable()
export class PunchRecorderService {
  constructor(
    private readonly punches: AttendancePunchRepository,
    private readonly attendance: AttendanceRepository,
    private readonly flexRepository: FlexRepository,
  ) {}

  async nextDirection(tenantId: string, employeeId: string, at: Date): Promise<PunchDirection> {
    const last = await this.punches.findLatestForEmployee(tenantId, employeeId, at);
    return last && localDateString(last.punchedAt) === localDateString(at) && last.direction === "In" ? "Out" : "In";
  }

  async record(tenantId: string, employeeId: string, input: RecordPunchInput): Promise<RecordPunchResult> {
    const last = await this.punches.findLatestForEmployee(tenantId, employeeId, input.at);
    const direction = input.direction === "Auto" ? await this.nextDirection(tenantId, employeeId, input.at) : input.direction;

    if (last && input.at.getTime() - last.punchedAt.getTime() < DEBOUNCE_SECONDS * 1000) {
      if (input.direction === "Auto" || last.direction === direction) {
        return { punch: last, deduplicated: true };
      }
    }

    const punch = await this.punches.create(tenantId, {
      employeeId,
      punchedAt: input.at,
      direction,
      source: input.source,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      accuracyMeters: input.accuracyMeters ?? null,
      geoFenceId: input.geoFenceId ?? null,
      withinFence: input.withinFence ?? null,
      distanceMeters: input.distanceMeters ?? null,
      flags: input.flags ?? [],
      deviceRef: input.deviceRef ?? null,
      verifyMode: input.verifyMode ?? null,
      deviceModel: input.deviceModel ?? null,
      osVersion: input.osVersion ?? null,
      wifiBssid: input.wifiBssid ?? null,
      wifiSsid: input.wifiSsid ?? null,
      selfieFileId: input.selfieFileId ?? null,
      offlineCapturedAt: input.offlineCapturedAt ?? null,
    });

    await this.rollUpDay(tenantId, employeeId, localDateString(input.at), input.source);
    return { punch, deduplicated: false };
  }

  /** Derives the per-day AttendanceDay (what payroll reads) from that day's punches. */
  async rollUpDay(tenantId: string, employeeId: string, dateString: string, source: string): Promise<void> {
    const { start, end } = localDayRange(dateString);
    const dayPunches = await this.punches.findForEmployeeInRange(tenantId, employeeId, start, end);
    if (dayPunches.length === 0) return;

    const firstIn = dayPunches.find((p) => p.direction === "In") ?? dayPunches[0];
    const lastOut = [...dayPunches].reverse().find((p) => p.direction === "Out" && p.punchedAt > firstIn.punchedAt);

    const checkInTime = localTimeString(firstIn.punchedAt);
    const checkOutTime = lastOut ? localTimeString(lastOut.punchedAt) : undefined;
    const workedHours = lastOut ? (lastOut.punchedAt.getTime() - firstIn.punchedAt.getTime()) / 3_600_000 : null;
    const status = workedHours !== null && workedHours < HALF_DAY_HOURS ? "HalfDay" : "Present";

    let flexCompliant: boolean | undefined;
    if (checkOutTime) {
      const flex = await this.flexRepository.findActiveForEmployee(tenantId, employeeId);
      if (flex) flexCompliant = evaluateFlexCompliance(flex.policy, checkInTime, checkOutTime);
    }

    await this.attendance.mark(tenantId, employeeId, attendanceDayDate(dateString), status, {
      checkInTime,
      checkOutTime,
      flexCompliant,
      source,
    });
  }
}
