import { Injectable } from "@nestjs/common";
import { EmployeeRepository } from "../people/employee/employee.repository";
import { CurrentEmployeeService } from "../people/current-employee.service";
import { RequestContextService } from "../platform/context/request-context.service";
import { ForbiddenAppError, ValidationAppError } from "../platform/errors/errors";
import { evaluateFlexCompliance } from "../workforce/flex/flex-compliance";
import { FlexRepository } from "../workforce/flex/flex.repository";
import { AttendanceRepository } from "./attendance.repository";
import type { MarkAttendanceDto } from "./dto/mark-attendance.dto";
import type { QrCheckInDto } from "./dto/qr-check-in.dto";
import { MobilePunchService } from "./punch/mobile-punch.service";
import { AttendanceQrTokenRepository } from "./qr/attendance-qr-token.repository";

const HR_ROLES = ["org_admin", "hr_ops"];
/** Rows written by a capture channel (phone/QR/biometric/approved regularization) — payroll reads these, so self-service never overwrites them. */
const PUNCH_SOURCES = ["Mobile", "QR", "Biometric", "Regularization"];

function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function todayUtcDate(): Date {
  return toUtcDate(new Date().toISOString().slice(0, 10));
}

/**
 * v1 slice of docs/08-submodule-specifications/07-workforce-management/01-attendance.md:
 * manual daily status only (Present/Absent/HalfDay), self-marked. No punch
 * events, shifts, geofencing, exceptions, regularization workflow, or period
 * finalization — those require capture-device and workflow infrastructure
 * this build doesn't have. AttendanceDay.source stays "Manual" until a real
 * capture channel exists to justify the field.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly repository: AttendanceRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly flexRepository: FlexRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly qrTokenRepository: AttendanceQrTokenRepository,
    private readonly punches: MobilePunchService,
    private readonly requestContext: RequestContextService,
  ) {}

  /**
   * Direct (manual) marking. HR may mark any employee on any past/today date; an employee may only mark THEMSELVES for
   * TODAY, and never over a row written by a capture channel. Corrections for past days go through the regularization
   * request flow (attendance/regularizations), which a manager/HR approves.
   */
  async mark(dto: MarkAttendanceDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const isHr = (this.requestContext.store?.roles ?? []).some((r) => HR_ROLES.includes(r));

    let targetEmployeeId = employee.id;
    if (dto.employeeId && dto.employeeId !== employee.id) {
      if (!isHr) throw new ForbiddenAppError(this.requestContext.correlationId);
      targetEmployeeId = dto.employeeId;
    }

    const date = toUtcDate(dto.date);
    if (date > todayUtcDate()) {
      throw new ValidationAppError([
        { field: "date", code: "FUTURE_DATE", message: "Attendance cannot be marked for a future date." },
      ]);
    }
    if (!isHr) {
      if (date.getTime() !== todayUtcDate().getTime()) {
        throw new ValidationAppError([
          { field: "date", code: "PAST_DATE", message: "You can only mark today. For an earlier day, submit an attendance correction request." },
        ]);
      }
      const existing = (await this.repository.findForEmployeeRange(tenantId, employee.id, date, date))[0];
      if (existing && PUNCH_SOURCES.includes(existing.source)) {
        throw new ValidationAppError([
          { field: "date", code: "PUNCH_RECORDED", message: "Today's attendance was already recorded by a punch and can't be changed here." },
        ]);
      }
    }

    let flexCompliant: boolean | undefined;
    if (dto.checkInTime && dto.checkOutTime) {
      const flexAssignment = await this.flexRepository.findActiveForEmployee(tenantId, targetEmployeeId);
      if (flexAssignment) {
        flexCompliant = evaluateFlexCompliance(flexAssignment.policy, dto.checkInTime, dto.checkOutTime);
      }
    }

    return this.repository.mark(tenantId, targetEmployeeId, date, dto.status, {
      checkInTime: dto.checkInTime,
      checkOutTime: dto.checkOutTime,
      flexCompliant,
    });
  }

  /**
   * QR attendance — a kiosk/site QR scan. The token is validated strictly (a string that matches an ACTIVE token of
   * this tenant), then the scan is recorded as a real punch (source "QR") through the same geofence + recorder path
   * as the phone punch, so it can't be replayed for a free "Present".
   */
  async checkInViaQr(dto: QrCheckInDto) {
    const { tenantId } = await this.currentEmployee.resolve();
    const token = (dto as { token?: unknown }).token;
    if (typeof token !== "string" || token.length < 8 || token.length > 200) {
      throw new ValidationAppError([{ field: "token", code: "INVALID_TOKEN", message: "This QR code is invalid or no longer active." }]);
    }
    const qrToken = await this.qrTokenRepository.findActiveByToken(tenantId, token);
    if (!qrToken) {
      throw new ValidationAppError([{ field: "token", code: "INVALID_TOKEN", message: "This QR code is invalid or no longer active." }]);
    }
    const { token: _token, ...punchFields } = dto;
    void _token;
    return this.punches.punch({ ...punchFields, direction: dto.direction ?? "Auto" }, "QR");
  }

  async listMine(from?: string, to?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const { rangeStart, rangeEnd } = this.resolveRange(from, to);
    return this.repository.findForEmployeeRange(tenantId, employee.id, rangeStart, rangeEnd);
  }

  /** Direct reports only (Employee.managerId), for the given date. No entry means "Not Marked". */
  async listTeamForDate(dateInput?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const date = dateInput ? toUtcDate(dateInput) : todayUtcDate();

    const reports = await this.employeeRepository.findByManagerId(tenantId, employee.id);
    if (reports.length === 0) return [];

    const records = await this.repository.findForEmployeesOnDate(
      tenantId,
      reports.map((r) => r.id),
      date,
    );
    const byEmployeeId = new Map(records.map((r) => [r.employeeId, r]));

    return reports.map((report) => ({
      employeeId: report.id,
      employeeCode: report.employeeCode,
      legalName: report.legalName,
      department: report.department?.name ?? null,
      date: date.toISOString().slice(0, 10),
      status: byEmployeeId.get(report.id)?.status ?? "Not Marked",
    }));
  }

  private resolveRange(from?: string, to?: string): { rangeStart: Date; rangeEnd: Date } {
    if (from && to) {
      return { rangeStart: toUtcDate(from), rangeEnd: toUtcDate(to) };
    }
    const today = new Date();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
    return { rangeStart: monthStart, rangeEnd: monthEnd };
  }
}
