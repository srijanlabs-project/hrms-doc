import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { localDateString, localDayRange } from "../attendance-time";
import type { EndFieldVisitDto, StartFieldVisitDto } from "./field-visit.dto";

const HR_ROLES = ["org_admin", "hr_ops"];

/** Field visit / on-duty log. Employees log their own visits; managers see their reports', HR sees everyone's. */
@Injectable()
export class FieldVisitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly employees: EmployeeRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async start(dto: StartFieldVisitDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const open = await this.prisma.withTenant(tenantId, (tx) => tx.fieldVisit.findFirst({ where: { tenantId, employeeId: employee.id, checkOutAt: null } }));
    if (open) throw new ValidationAppError([{ field: "clientName", code: "VISIT_OPEN", message: "You already have a visit in progress. Check out of it first." }]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.fieldVisit.create({
        data: {
          tenantId,
          employeeId: employee.id,
          clientName: dto.clientName.trim(),
          place: dto.place.trim(),
          notes: dto.notes?.trim() || null,
          checkInAt: new Date(),
          inLatitude: dto.latitude,
          inLongitude: dto.longitude,
          inAccuracyMeters: dto.accuracyMeters,
          mockLocation: dto.mockLocation ?? false,
        },
      }),
    );
  }

  async end(id: string, dto: EndFieldVisitDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const visit = await tx.fieldVisit.findFirst({ where: { id, tenantId, employeeId: employee.id } });
      if (!visit) throw new NotFoundAppError("OBJ-FIELD-VISIT", "Visit not found.");
      if (visit.checkOutAt) throw new ValidationAppError([{ field: "id", code: "ALREADY_ENDED", message: "This visit is already checked out." }]);
      return tx.fieldVisit.update({
        where: { id },
        data: {
          checkOutAt: new Date(),
          outLatitude: dto.latitude,
          outLongitude: dto.longitude,
          notes: dto.notes ? [visit.notes, dto.notes.trim()].filter(Boolean).join("\n") : undefined,
          mockLocation: visit.mockLocation || (dto.mockLocation ?? false),
        },
      });
    });
  }

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.prisma.withTenant(tenantId, (tx) => tx.fieldVisit.findMany({ where: { tenantId, employeeId: employee.id }, orderBy: { checkInAt: "desc" }, take: 60 }));
  }

  /** Direct reports' visits for a day (default today); HR sees the whole company. */
  async listTeam(date?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const isHr = (this.requestContext.store?.roles ?? []).some((r) => HR_ROLES.includes(r));
    const { start, end } = localDayRange(date ?? localDateString(new Date()));
    const reportIds = isHr ? null : (await this.employees.findByManagerId(tenantId, employee.id)).map((e) => e.id);
    if (reportIds && reportIds.length === 0) return [];
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.fieldVisit.findMany({
        where: { tenantId, checkInAt: { gte: start, lt: end }, ...(reportIds ? { employeeId: { in: reportIds } } : {}) },
        orderBy: { checkInAt: "desc" },
        take: 300,
      }),
    );
    const names = await this.prisma.withTenant(tenantId, (tx) =>
      tx.employee.findMany({ where: { tenantId, id: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { id: true, legalName: true, employeeCode: true } }),
    );
    const byId = new Map(names.map((n) => [n.id, n]));
    return rows.map((r) => ({ ...r, employee: byId.get(r.employeeId) ?? null }));
  }
}
