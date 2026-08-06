import { Injectable } from "@nestjs/common";
import type { BenefitsEnrollmentWindow } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class BenefitsEnrollmentWindowRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { name: string; opensAt: Date; closesAt: Date }): Promise<BenefitsEnrollmentWindow> {
    return this.prisma.withTenant(tenantId, (tx) => tx.benefitsEnrollmentWindow.create({ data: { tenantId, ...data } }));
  }

  findAll(tenantId: string): Promise<BenefitsEnrollmentWindow[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.benefitsEnrollmentWindow.findMany({ where: { tenantId }, orderBy: { opensAt: "desc" } }),
    );
  }

  /** Any Active window covering today. Distinct from findAll's count check — used to decide whether the tenant has opted into gating at all. */
  findOpenNow(tenantId: string): Promise<BenefitsEnrollmentWindow | null> {
    const now = new Date();
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.benefitsEnrollmentWindow.findFirst({ where: { tenantId, status: "Active", opensAt: { lte: now }, closesAt: { gte: now } } }),
    );
  }

  countAll(tenantId: string): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) => tx.benefitsEnrollmentWindow.count({ where: { tenantId } }));
  }
}
