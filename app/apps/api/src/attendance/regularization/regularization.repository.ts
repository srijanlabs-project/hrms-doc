import { Injectable } from "@nestjs/common";
import type { AttendanceRegularization } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

type Names = Map<string, { id: string; legalName: string; employeeCode: string }>;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class RegularizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { employeeId: string; date: Date; inTime?: string; outTime?: string; reason: string; approverId: string | null }) {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceRegularization.create({ data: { ...data, tenantId } }));
  }

  findById(tenantId: string, id: string): Promise<AttendanceRegularization | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceRegularization.findFirst({ where: { id, tenantId } }));
  }

  findPendingForDate(tenantId: string, employeeId: string, date: Date) {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendanceRegularization.findFirst({ where: { tenantId, employeeId, date, status: "Pending" } }));
  }

  findMine(tenantId: string, employeeId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceRegularization.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "desc" }, take: 100 }),
    );
  }

  /** `approverId` set → that manager's queue; null → every pending request (HR view). */
  findQueue(tenantId: string, approverEmployeeId: string | null, status?: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceRegularization.findMany({
        where: { tenantId, ...(approverEmployeeId ? { approverId: approverEmployeeId } : {}), ...(status ? { status } : {}) },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    );
  }

  decide(tenantId: string, id: string, data: { status: string; decidedByUserId?: string; decisionNote?: string }) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      // Only a Pending row can transition; guards against double-decisions racing.
      const res = await tx.attendanceRegularization.updateMany({ where: { id, tenantId, status: "Pending" }, data: { ...data, decidedAt: new Date() } });
      return res.count === 1 ? tx.attendanceRegularization.findFirst({ where: { id, tenantId } }) : null;
    });
  }

  employeeNames(tenantId: string, ids: string[]): Promise<Names> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.employee.findMany({ where: { tenantId, id: { in: [...new Set(ids)] } }, select: { id: true, legalName: true, employeeCode: true } });
      return new Map(rows.map((r) => [r.id, r]));
    });
  }
}
