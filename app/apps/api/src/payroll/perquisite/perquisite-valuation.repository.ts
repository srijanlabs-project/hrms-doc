import { Injectable } from "@nestjs/common";
import type { PerquisiteValuation, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class PerquisiteValuationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.PerquisiteValuationUncheckedCreateInput, "tenantId">): Promise<PerquisiteValuation> {
    return this.prisma.withTenant(tenantId, (tx) => tx.perquisiteValuation.create({ data: { ...data, tenantId } }));
  }

  findForEmployeeInFy(tenantId: string, employeeId: string, financialYear: string): Promise<PerquisiteValuation[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perquisiteValuation.findMany({ where: { tenantId, employeeId, financialYear }, orderBy: { createdAt: "asc" } }),
    );
  }
}
