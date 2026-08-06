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

  /** Any life event whose window covers today for this employee. */
  findOpenForEmployee(tenantId: string, employeeId: string): Promise<LifeEvent | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.lifeEvent.findFirst({ where: { tenantId, employeeId, windowClosesAt: { gte: new Date() } } }),
    );
  }
}
