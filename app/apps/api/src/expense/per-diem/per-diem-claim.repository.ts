import { Injectable } from "@nestjs/common";
import type { PerDiemClaim, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type PerDiemClaimWithEmployee = PerDiemClaim & {
  employee: { id: string; legalName: string; employeeCode: string };
  policy: { id: string; category: string; dailyRate: number };
};

const includeAll = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
  policy: { select: { id: true, category: true, dailyRate: true } },
} satisfies Prisma.PerDiemClaimInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class PerDiemClaimRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.PerDiemClaimUncheckedCreateInput, "tenantId">,
  ): Promise<PerDiemClaimWithEmployee> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.create({ data: { ...data, tenantId }, include: includeAll }),
    );
  }

  findById(tenantId: string, id: string): Promise<PerDiemClaimWithEmployee | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.perDiemClaim.findFirst({ where: { id, tenantId }, include: includeAll }));
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<PerDiemClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.findMany({ where: { tenantId, employeeId }, include: includeAll, orderBy: { createdAt: "desc" } }),
    );
  }

  findForApprover(tenantId: string, approverId: string): Promise<PerDiemClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.findMany({ where: { tenantId, approverId }, include: includeAll, orderBy: { createdAt: "desc" } }),
    );
  }

  findAll(tenantId: string): Promise<PerDiemClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.findMany({ where: { tenantId }, include: includeAll, orderBy: { createdAt: "desc" } }),
    );
  }

  async decide(
    tenantId: string,
    id: string,
    data: { status: string; decisionNote?: string; decidedByUserId: string },
  ): Promise<number> {
    // Guarded Pending -> decided transition; 0 rows = another decision already won.
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.updateMany({ where: { id, tenantId, status: "Pending" }, data: { ...data, decidedAt: new Date() } }),
    );
    return result.count;
  }

  /** Days already claimed (Pending/Approved/Paid) against a trip — used to stop duplicate/over-claiming. */
  async sumLiveDaysForTrip(tenantId: string, travelRequestId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.aggregate({
        where: { tenantId, travelRequestId, status: { in: ["Pending", "Approved", "Paid"] } },
        _sum: { numberOfDays: true },
      }),
    );
    return result._sum.numberOfDays ?? 0;
  }

  findTrip(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.travelRequest.findFirst({
        where: { id, tenantId, deletedAt: null },
        select: { id: true, employeeId: true, status: true, startDate: true, endDate: true },
      }),
    );
  }

  async markPaid(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemClaim.updateMany({ where: { id, tenantId, status: "Approved" }, data: { status: "Paid", paidAt: new Date() } }),
    );
    return result.count;
  }
}
