import { Injectable } from "@nestjs/common";
import type { LifeEvent } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class LifeEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, employeeId: string, data: { eventType: string; eventDate: Date; windowClosesAt: Date }): Promise<LifeEvent> {
    return this.prisma.withTenant(tenantId, (tx) => tx.lifeEvent.create({ data: { tenantId, employeeId, ...data } }));
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<LifeEvent[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.lifeEvent.findMany({ where: { tenantId, employeeId }, orderBy: { eventDate: "desc" } }),
    );
  }

  /** Any HR-VERIFIED life event whose window covers today for this employee (an unverified claim opens nothing). */
  findOpenForEmployee(tenantId: string, employeeId: string): Promise<LifeEvent | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.lifeEvent.findFirst({ where: { tenantId, employeeId, verifiedAt: { not: null }, windowClosesAt: { gte: new Date() } } }),
    );
  }

  findById(tenantId: string, id: string): Promise<LifeEvent | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.lifeEvent.findFirst({ where: { id, tenantId } }));
  }

  findPendingVerification(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.lifeEvent.findMany({
        where: { tenantId, verifiedAt: null },
        include: { employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { createdAt: "asc" },
      }),
    );
  }

  /** Guarded: only an as-yet-unverified event can be verified (returns rows changed). */
  async verify(tenantId: string, id: string, verifiedByUserId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.lifeEvent.updateMany({ where: { id, tenantId, verifiedAt: null }, data: { verifiedAt: new Date(), verifiedByUserId } }),
    );
    return result.count;
  }
}
