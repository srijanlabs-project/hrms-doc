import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotificationService } from "../../notifications/notification.service";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { localDateString } from "../attendance-time";
import { AttendanceRepository } from "../attendance.repository";
import { HALF_DAY_HOURS } from "../punch/punch-recorder.service";
import type { CreateRegularizationDto } from "./regularization.dto";
import { RegularizationRepository } from "./regularization.repository";

const HR_ROLES = ["org_admin", "hr_ops"];
const MAX_BACKDATE_DAYS = 31;
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Missed-punch / attendance correction. The employee asks for a date's in/out times to be set with a reason; their
 * manager (or HR when there is no manager) approves. Approval writes the AttendanceDay (source "Regularization") —
 * the only path for correcting past days, since direct self-marking is limited to today.
 */
@Injectable()
export class RegularizationService {
  constructor(
    private readonly repository: RegularizationRepository,
    private readonly attendance: AttendanceRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly authRepository: AuthRepository,
    private readonly notifications: NotificationService,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateRegularizationDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const date = new Date(`${dto.date.slice(0, 10)}T00:00:00.000Z`);
    const today = new Date(`${localDateString(new Date())}T00:00:00.000Z`);
    if (date > today) throw new ValidationAppError([{ field: "date", code: "FUTURE_DATE", message: "You can't correct a future date." }]);
    if (today.getTime() - date.getTime() > MAX_BACKDATE_DAYS * 86_400_000) {
      throw new ValidationAppError([{ field: "date", code: "TOO_OLD", message: `Corrections can only be requested for the last ${MAX_BACKDATE_DAYS} days. Contact HR.` }]);
    }
    if (!dto.inTime && !dto.outTime) throw new ValidationAppError([{ field: "inTime", code: "TIME_REQUIRED", message: "Enter the in time, the out time, or both." }]);
    if (dto.inTime && dto.outTime && minutes(dto.outTime) <= minutes(dto.inTime)) {
      throw new ValidationAppError([{ field: "outTime", code: "OUT_BEFORE_IN", message: "Out time must be after the in time." }]);
    }
    if (await this.repository.findPendingForDate(tenantId, employee.id, date)) {
      throw new ValidationAppError([{ field: "date", code: "DUPLICATE", message: "You already have a pending correction for this date." }]);
    }

    const row = await this.repository.create(tenantId, { employeeId: employee.id, date, inTime: dto.inTime, outTime: dto.outTime, reason: dto.reason.trim(), approverId: employee.managerId ?? null });

    const label = `${dto.date.slice(0, 10)}`;
    if (employee.managerId) {
      const managerUser = await this.authRepository.findUserByEmployeeId(tenantId, employee.managerId);
      if (managerUser) await this.notifyUser(tenantId, managerUser.id, "attendance.regularization.submitted", "Attendance correction request", `${employee.legalName} asked to correct attendance for ${label}.`);
    } else {
      const hr = await this.authRepository.findUsersWithAnyRole(tenantId, HR_ROLES);
      await Promise.all(hr.filter((u) => u.employeeId !== employee.id).map((u) => this.notifyUser(tenantId, u.id, "attendance.regularization.submitted", "Attendance correction request", `${employee.legalName} asked to correct attendance for ${label}.`)));
    }
    return row;
  }

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findMine(tenantId, employee.id);
  }

  /** Requests awaiting (or decided by) me: direct reports for a manager; everyone's for HR. */
  async listTeam(status?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const isHr = this.isHr();
    const rows = await this.repository.findQueue(tenantId, isHr ? null : employee.id, status);
    // HR sees all; never show someone their own request in the approval queue.
    const visible = rows.filter((r) => r.employeeId !== employee.id);
    const names = await this.repository.employeeNames(tenantId, visible.map((r) => r.employeeId));
    return visible.map((r) => ({ ...r, employee: names.get(r.employeeId) ?? null }));
  }

  async approve(id: string, note?: string) {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    const row = await this.loadActionable(tenantId, id, employee.id, userId);

    const existing = (await this.attendance.findForEmployeeRange(tenantId, row.employeeId, row.date, row.date))[0];
    const inTime = row.inTime ?? existing?.checkInTime ?? undefined;
    const outTime = row.outTime ?? existing?.checkOutTime ?? undefined;
    const worked = inTime && outTime ? (minutes(outTime) - minutes(inTime)) / 60 : null;
    const status = worked !== null && worked < HALF_DAY_HOURS ? "HalfDay" : "Present";

    const decided = await this.repository.decide(tenantId, id, { status: "Approved", decidedByUserId: userId, decisionNote: note });
    if (!decided) throw new ValidationAppError([{ field: "id", code: "ALREADY_DECIDED", message: "This request was already decided." }]);
    await this.attendance.mark(tenantId, row.employeeId, row.date, status, { checkInTime: inTime, checkOutTime: outTime, source: "Regularization" });
    await this.notifyEmployee(tenantId, row.employeeId, "attendance.regularization.approved", "Attendance correction approved", `Your attendance for ${row.date.toISOString().slice(0, 10)} was updated.`);
    return decided;
  }

  async reject(id: string, note?: string) {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    const row = await this.loadActionable(tenantId, id, employee.id, userId);
    const decided = await this.repository.decide(tenantId, id, { status: "Rejected", decidedByUserId: userId, decisionNote: note });
    if (!decided) throw new ValidationAppError([{ field: "id", code: "ALREADY_DECIDED", message: "This request was already decided." }]);
    await this.notifyEmployee(tenantId, row.employeeId, "attendance.regularization.rejected", "Attendance correction rejected", note ? `Reason: ${note}` : `Your correction for ${row.date.toISOString().slice(0, 10)} was not approved.`);
    return decided;
  }

  async cancel(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const row = await this.repository.findById(tenantId, id);
    if (!row || row.employeeId !== employee.id) throw new NotFoundAppError("OBJ-REGULARIZATION", "Request not found.");
    const decided = await this.repository.decide(tenantId, id, { status: "Cancelled" });
    if (!decided) throw new ValidationAppError([{ field: "id", code: "NOT_PENDING", message: "Only a pending request can be cancelled." }]);
    return decided;
  }

  /** Finds the pending request and enforces: not your own, and you're the assigned approver or HR. */
  private async loadActionable(tenantId: string, id: string, actingEmployeeId: string, userId: string) {
    const row = await this.repository.findById(tenantId, id);
    if (!row) throw new NotFoundAppError("OBJ-REGULARIZATION", "Request not found.");
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, row.employeeId);
    if (!this.isHr() && row.approverId !== actingEmployeeId) throw new ForbiddenAppError(this.requestContext.correlationId);
    if (row.status !== "Pending") throw new ValidationAppError([{ field: "id", code: "NOT_PENDING", message: `This request is already ${row.status.toLowerCase()}.` }]);
    return row;
  }

  private isHr() {
    return (this.requestContext.store?.roles ?? []).some((r) => HR_ROLES.includes(r));
  }

  private async notifyEmployee(tenantId: string, employeeId: string, type: string, title: string, body: string) {
    const user = await this.authRepository.findUserByEmployeeId(tenantId, employeeId);
    if (user) await this.notifyUser(tenantId, user.id, type, title, body);
  }

  private notifyUser(tenantId: string, userId: string, type: string, title: string, body: string) {
    return this.notifications.notify(tenantId, userId, { type, title, body, linkPath: "/attendance" });
  }
}
