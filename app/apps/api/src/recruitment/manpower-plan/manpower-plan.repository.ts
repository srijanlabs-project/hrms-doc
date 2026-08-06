import { Injectable } from "@nestjs/common";
import type { ManpowerPlan, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type ManpowerPlanWithDepartment = ManpowerPlan & { department: { id: string; name: string } };

const includeDepartment = { department: { select: { id: true, name: true } } } satisfies Prisma.ManpowerPlanInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ManpowerPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: { departmentId: string; periodYear: number; approvedHeadcount: number; justification?: string },
  ): Promise<ManpowerPlanWithDepartment> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.manpowerPlan.create({ data: { ...data, tenantId }, include: includeDepartment }),
    );
  }

  findAll(tenantId: string): Promise<ManpowerPlanWithDepartment[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.manpowerPlan.findMany({ where: { tenantId }, include: includeDepartment, orderBy: [{ periodYear: "desc" }, { createdAt: "desc" }] }),
    );
  }

  findById(tenantId: string, id: string): Promise<ManpowerPlanWithDepartment | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.manpowerPlan.findFirst({ where: { id, tenantId }, include: includeDepartment }),
    );
  }

  updateStatus(
    tenantId: string,
    id: string,
    data: { status: string; approvedByUserId?: string; approvedAt?: Date },
  ): Promise<ManpowerPlan> {
    return this.prisma.withTenant(tenantId, (tx) => tx.manpowerPlan.update({ where: { id }, data }));
  }
}
