import { Injectable } from "@nestjs/common";
import type { Dependent, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class DependentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, employeeId: string, data: Omit<Prisma.DependentUncheckedCreateInput, "tenantId" | "employeeId">): Promise<Dependent> {
    return this.prisma.withTenant(tenantId, (tx) => tx.dependent.create({ data: { ...data, tenantId, employeeId } }));
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<Dependent[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.dependent.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "asc" } }),
    );
  }

  delete(tenantId: string, id: string): Promise<Dependent> {
    return this.prisma.withTenant(tenantId, (tx) => tx.dependent.delete({ where: { id } }));
  }
}
