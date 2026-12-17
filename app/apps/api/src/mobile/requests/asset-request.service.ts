import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotificationService } from "../../notifications/notification.service";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import type { CreateAssetRequestDto } from "./asset-request.dto";

const HR_ROLES = ["org_admin", "hr_ops"];

/**
 * Asset desk requests: an employee asks for a new asset or to hand one back. HR (the asset desk) decides and marks
 * fulfilled; actually assigning/returning the physical asset stays in the existing HR asset screens.
 */
@Injectable()
export class AssetRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly authRepository: AuthRepository,
    private readonly notifications: NotificationService,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateAssetRequestDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    if (dto.kind === "Return") {
      if (!dto.assignmentId) throw new ValidationAppError([{ field: "assignmentId", code: "REQUIRED", message: "Choose the asset you're returning." }]);
      const owned = await this.prisma.withTenant(tenantId, (tx) =>
        tx.assetAssignment.findFirst({ where: { id: dto.assignmentId, tenantId, employeeId: employee.id, status: "Assigned", deletedAt: null } }),
      );
      if (!owned) throw new ValidationAppError([{ field: "assignmentId", code: "NOT_YOURS", message: "That asset isn't currently assigned to you." }]);
      const dup = await this.prisma.withTenant(tenantId, (tx) => tx.assetRequest.findFirst({ where: { tenantId, assignmentId: dto.assignmentId, status: { in: ["Pending", "Approved"] } } }));
      if (dup) throw new ValidationAppError([{ field: "assignmentId", code: "DUPLICATE", message: "A return request for this asset is already open." }]);
    }
    const row = await this.prisma.withTenant(tenantId, (tx) =>
      tx.assetRequest.create({
        data: { tenantId, employeeId: employee.id, kind: dto.kind, category: dto.category, description: dto.description.trim(), justification: dto.justification?.trim() || null, assignmentId: dto.kind === "Return" ? dto.assignmentId : null },
      }),
    );
    const hr = await this.authRepository.findUsersWithAnyRole(tenantId, HR_ROLES);
    await Promise.all(
      hr
        .filter((u) => u.employeeId !== employee.id)
        .map((u) => this.notifications.notify(tenantId, u.id, { type: "asset.request.submitted", title: dto.kind === "Return" ? "Asset return request" : "Asset request", body: `${employee.legalName}: ${dto.description.trim()}`, linkPath: "/approvals" })),
    );
    return row;
  }

  async mine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.prisma.withTenant(tenantId, (tx) => tx.assetRequest.findMany({ where: { tenantId, employeeId: employee.id }, orderBy: { createdAt: "desc" }, take: 50 }));
  }

  async cancel(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const res = await this.prisma.withTenant(tenantId, (tx) => tx.assetRequest.updateMany({ where: { id, tenantId, employeeId: employee.id, status: "Pending" }, data: { status: "Cancelled" } }));
    if (res.count !== 1) throw new NotFoundAppError("OBJ-ASSET-REQUEST", "Only your own pending request can be cancelled.");
    return { cancelled: true };
  }

  /** HR asset desk queue. */
  async queue(status?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    this.requireHr();
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.assetRequest.findMany({ where: { tenantId, ...(status ? { status } : {}), NOT: { employeeId: employee.id } }, orderBy: { createdAt: "desc" }, take: 100 }),
    );
    const names = await this.prisma.withTenant(tenantId, (tx) => tx.employee.findMany({ where: { tenantId, id: { in: rows.map((r) => r.employeeId) } }, select: { id: true, legalName: true, employeeCode: true } }));
    const byId = new Map(names.map((n) => [n.id, n]));
    return rows.map((r) => ({ ...r, employee: byId.get(r.employeeId) ?? null }));
  }

  decide(id: string, decision: "Approved" | "Rejected" | "Fulfilled", note?: string) {
    return this.transition(id, decision, note);
  }

  private async transition(id: string, decision: "Approved" | "Rejected" | "Fulfilled", note?: string) {
    const { tenantId, userId } = await this.currentEmployee.resolve();
    this.requireHr();
    const row = await this.prisma.withTenant(tenantId, (tx) => tx.assetRequest.findFirst({ where: { id, tenantId } }));
    if (!row) throw new NotFoundAppError("OBJ-ASSET-REQUEST", "Request not found.");
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, row.employeeId);
    const from = decision === "Fulfilled" ? ["Approved"] : ["Pending"];
    const res = await this.prisma.withTenant(tenantId, (tx) =>
      tx.assetRequest.updateMany({ where: { id, tenantId, status: { in: from } }, data: { status: decision, decidedByUserId: userId, decidedAt: new Date(), decisionNote: note } }),
    );
    if (res.count !== 1) throw new ValidationAppError([{ field: "id", code: "INVALID_STATE", message: `This request is ${row.status.toLowerCase()} and can't be marked ${decision.toLowerCase()}.` }]);
    const subject = await this.authRepository.findUserByEmployeeId(tenantId, row.employeeId);
    if (subject) {
      await this.notifications.notify(tenantId, subject.id, {
        type: `asset.request.${decision.toLowerCase()}`,
        title: `Asset request ${decision.toLowerCase()}`,
        body: note ? `${row.description} — ${note}` : row.description,
        linkPath: "/assets",
      });
    }
    return this.prisma.withTenant(tenantId, (tx) => tx.assetRequest.findFirst({ where: { id, tenantId } }));
  }

  private requireHr() {
    if (!(this.requestContext.store?.roles ?? []).some((r) => HR_ROLES.includes(r))) throw new ForbiddenAppError(this.requestContext.correlationId);
  }
}
