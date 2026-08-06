import { Injectable } from "@nestjs/common";
import type { DisasterRecoveryPlan, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class DisasterRecoveryPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.DisasterRecoveryPlanUncheckedCreateInput, "tenantId">): Promise<DisasterRecoveryPlan> {
    return this.prisma.withTenant(tenantId, (tx) => tx.disasterRecoveryPlan.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<DisasterRecoveryPlan[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.disasterRecoveryPlan.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<DisasterRecoveryPlan | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.disasterRecoveryPlan.findFirst({ where: { id, tenantId } }));
  }

  activate(tenantId: string, id: string): Promise<DisasterRecoveryPlan> {
    return this.prisma.withTenant(tenantId, (tx) => tx.disasterRecoveryPlan.update({ where: { id }, data: { status: "Active" } }));
  }

  recordTest(tenantId: string, id: string): Promise<DisasterRecoveryPlan> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.disasterRecoveryPlan.update({ where: { id }, data: { lastTestedAt: new Date() } }),
    );
  }
}
