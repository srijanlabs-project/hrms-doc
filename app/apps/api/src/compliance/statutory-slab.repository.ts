import { Injectable } from "@nestjs/common";
import type { StatutorySlab } from "@prisma/client";
import { PrismaService } from "../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class StatutorySlabRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllForType(tenantId: string, type: string): Promise<StatutorySlab[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.statutorySlab.findMany({ where: { tenantId, type } }));
  }

  findAll(tenantId: string): Promise<StatutorySlab[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.statutorySlab.findMany({ where: { tenantId }, orderBy: [{ type: "asc" }, { state: "asc" }] }));
  }

  upsert(
    tenantId: string,
    data: { state: string; type: string; threshold?: number; amount?: number; employeeAmount?: number; employerAmount?: number },
  ): Promise<StatutorySlab> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.statutorySlab.upsert({
        where: { tenantId_state_type: { tenantId, state: data.state, type: data.type } },
        create: { tenantId, ...data },
        update: data,
      }),
    );
  }
}
