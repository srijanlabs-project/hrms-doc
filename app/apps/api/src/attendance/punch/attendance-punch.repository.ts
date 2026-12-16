import { Injectable } from "@nestjs/common";
import type { AttendancePunch, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type NewPunch = Omit<Prisma.AttendancePunchUncheckedCreateInput, "tenantId" | "id" | "createdAt">;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class AttendancePunchRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: NewPunch): Promise<AttendancePunch> {
    return this.prisma.withTenant(tenantId, (tx) => tx.attendancePunch.create({ data: { ...data, tenantId } }));
  }

  /** Most recent punch strictly before `before` (or ever, if omitted) — drives Auto direction and double-scan de-duplication. */
  findLatestForEmployee(tenantId: string, employeeId: string, before?: Date): Promise<AttendancePunch | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendancePunch.findFirst({
        where: { tenantId, employeeId, ...(before ? { punchedAt: { lte: before } } : {}) },
        orderBy: { punchedAt: "desc" },
      }),
    );
  }

  findForEmployeeInRange(tenantId: string, employeeId: string, from: Date, to: Date): Promise<AttendancePunch[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendancePunch.findMany({
        where: { tenantId, employeeId, punchedAt: { gte: from, lt: to } },
        orderBy: { punchedAt: "asc" },
      }),
    );
  }

  /** HR review list; `flaggedOnly` surfaces mock-location / outside-fence punches recorded under Warn mode. */
  findForTenantInRange(
    tenantId: string,
    from: Date,
    to: Date,
    opts: { employeeId?: string; flaggedOnly?: boolean; take?: number },
  ) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendancePunch.findMany({
        where: {
          tenantId,
          punchedAt: { gte: from, lt: to },
          ...(opts.employeeId ? { employeeId: opts.employeeId } : {}),
          ...(opts.flaggedOnly ? { NOT: { flags: { equals: [] } } } : {}),
        },
        include: { employee: { select: { employeeCode: true, legalName: true } }, geoFence: { select: { name: true } } },
        orderBy: { punchedAt: "desc" },
        take: opts.take ?? 200,
      }),
    );
  }
}
