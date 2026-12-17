import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotificationService } from "../../notifications/notification.service";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import type { DecideResignationDto, SubmitResignationDto } from "./resignation.dto";

const HR_ROLES = ["org_admin", "hr_ops"];
const NOTICE_SETTING_KEY = "exit.notice.days";
const DEFAULT_NOTICE_DAYS = 30;
const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

/**
 * Employee-initiated resignation. Submitting/approving only records the agreed intent and last day — the actual
 * separation (status change, F&F, alumni) is still run by HR through people/employees/:id/separate.
 */
@Injectable()
export class ResignationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly authRepository: AuthRepository,
    private readonly notifications: NotificationService,
    private readonly requestContext: RequestContextService,
  ) {}

  private async noticeDays(tenantId: string): Promise<number> {
    const row = await this.prisma.withTenant(tenantId, (tx) => tx.systemSetting.findFirst({ where: { tenantId, key: NOTICE_SETTING_KEY } }));
    const n = Number(row?.value);
    return Number.isFinite(n) && n >= 0 && n <= 365 ? Math.round(n) : DEFAULT_NOTICE_DAYS;
  }

  async mine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const [noticePeriodDays, items] = await Promise.all([
      this.noticeDays(tenantId),
      this.prisma.withTenant(tenantId, (tx) => tx.resignationRequest.findMany({ where: { tenantId, employeeId: employee.id }, orderBy: { createdAt: "desc" }, take: 10 })),
    ]);
    return { noticePeriodDays, items };
  }

  async submit(dto: SubmitResignationDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const noticePeriodDays = await this.noticeDays(tenantId);
    const lastDay = asDate(dto.proposedLastDay);
    const today = asDate(dateOnly(new Date()));
    if (lastDay < today) throw new ValidationAppError([{ field: "proposedLastDay", code: "PAST_DATE", message: "The last working day can't be in the past." }]);
    const active = await this.prisma.withTenant(tenantId, (tx) =>
      tx.resignationRequest.findFirst({ where: { tenantId, employeeId: employee.id, status: { in: ["Pending", "Approved"] } } }),
    );
    if (active) throw new ValidationAppError([{ field: "reason", code: "ALREADY_ACTIVE", message: "You already have a resignation in progress. Withdraw it first to submit a new one." }]);

    const row = await this.prisma.withTenant(tenantId, (tx) =>
      tx.resignationRequest.create({ data: { tenantId, employeeId: employee.id, reason: dto.reason.trim(), proposedLastDay: lastDay, noticePeriodDays, approverId: employee.managerId ?? null } }),
    );
    const body = `${employee.legalName} submitted a resignation; proposed last day ${dateOnly(lastDay)}.`;
    if (employee.managerId) {
      const mgr = await this.authRepository.findUserByEmployeeId(tenantId, employee.managerId);
      if (mgr) await this.notifications.notify(tenantId, mgr.id, { type: "exit.resignation.submitted", title: "Resignation submitted", body, linkPath: "/approvals" });
    }
    const hr = await this.authRepository.findUsersWithAnyRole(tenantId, HR_ROLES);
    await Promise.all(hr.filter((u) => u.employeeId !== employee.id).map((u) => this.notifications.notify(tenantId, u.id, { type: "exit.resignation.submitted", title: "Resignation submitted", body, linkPath: "/approvals" })));
    return { ...row, shortNotice: (lastDay.getTime() - today.getTime()) / 86_400_000 < noticePeriodDays };
  }

  async withdraw(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const row = await this.prisma.withTenant(tenantId, (tx) => tx.resignationRequest.findFirst({ where: { id, tenantId, employeeId: employee.id } }));
    if (!row) throw new NotFoundAppError("OBJ-RESIGNATION", "Resignation not found.");
    if (!["Pending", "Approved"].includes(row.status)) throw new ValidationAppError([{ field: "id", code: "NOT_ACTIVE", message: `This resignation is already ${row.status.toLowerCase()}.` }]);
    const updated = await this.prisma.withTenant(tenantId, (tx) => tx.resignationRequest.update({ where: { id }, data: { status: "Withdrawn" } }));
    const hr = await this.authRepository.findUsersWithAnyRole(tenantId, HR_ROLES);
    await Promise.all(hr.filter((u) => u.employeeId !== employee.id).map((u) => this.notifications.notify(tenantId, u.id, { type: "exit.resignation.withdrawn", title: "Resignation withdrawn", body: `${employee.legalName} withdrew their resignation.`, linkPath: "/approvals" })));
    return updated;
  }

  /** Manager: direct reports' resignations. HR: everyone's. Never the caller's own. */
  async team(status?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const hr = this.isHr();
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.resignationRequest.findMany({ where: { tenantId, ...(hr ? {} : { approverId: employee.id }), ...(status ? { status } : {}), NOT: { employeeId: employee.id } }, orderBy: { createdAt: "desc" }, take: 100 }),
    );
    const names = await this.prisma.withTenant(tenantId, (tx) => tx.employee.findMany({ where: { tenantId, id: { in: rows.map((r) => r.employeeId) } }, select: { id: true, legalName: true, employeeCode: true } }));
    const byId = new Map(names.map((n) => [n.id, n]));
    return rows.map((r) => ({ ...r, employee: byId.get(r.employeeId) ?? null }));
  }

  async decide(id: string, decision: "Approved" | "Rejected", dto: DecideResignationDto) {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    const row = await this.prisma.withTenant(tenantId, (tx) => tx.resignationRequest.findFirst({ where: { id, tenantId } }));
    if (!row) throw new NotFoundAppError("OBJ-RESIGNATION", "Resignation not found.");
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, row.employeeId);
    if (!this.isHr() && row.approverId !== employee.id) throw new ForbiddenAppError(this.requestContext.correlationId);
    if (row.status !== "Pending") throw new ValidationAppError([{ field: "id", code: "NOT_PENDING", message: `This resignation is already ${row.status.toLowerCase()}.` }]);
    const res = await this.prisma.withTenant(tenantId, (tx) =>
      tx.resignationRequest.updateMany({
        where: { id, tenantId, status: "Pending" },
        data: { status: decision, decidedByUserId: userId, decidedAt: new Date(), decisionNote: dto.note, approvedLastDay: decision === "Approved" ? (dto.approvedLastDay ? asDate(dto.approvedLastDay) : row.proposedLastDay) : null },
      }),
    );
    if (res.count !== 1) throw new ValidationAppError([{ field: "id", code: "ALREADY_DECIDED", message: "This resignation was already decided." }]);
    const subject = await this.authRepository.findUserByEmployeeId(tenantId, row.employeeId);
    if (subject) {
      await this.notifications.notify(tenantId, subject.id, {
        type: `exit.resignation.${decision.toLowerCase()}`,
        title: decision === "Approved" ? "Resignation accepted" : "Resignation not accepted",
        body: decision === "Approved" ? "Your resignation was accepted. HR will contact you about the exit process." : dto.note ? `Reason: ${dto.note}` : "Please speak to your manager or HR.",
        linkPath: "/resignation",
      });
    }
    return this.prisma.withTenant(tenantId, (tx) => tx.resignationRequest.findFirst({ where: { id, tenantId } }));
  }

  private isHr() {
    return (this.requestContext.store?.roles ?? []).some((r) => HR_ROLES.includes(r));
  }
}
