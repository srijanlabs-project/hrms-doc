import { Injectable } from "@nestjs/common";
import type { CtcComponentDefinition } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CtcComponentDefinitionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { code: string; name: string; calculationBasis: string; sequence?: number; isActive?: boolean }): Promise<CtcComponentDefinition> {
    return this.prisma.withTenant(tenantId, (tx) => tx.ctcComponentDefinition.create({ data: { ...data, tenantId } }));
  }

  list(tenantId: string): Promise<CtcComponentDefinition[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcComponentDefinition.findMany({ where: { tenantId, deletedAt: null }, orderBy: { sequence: "asc" } }),
    );
  }

  findByCode(tenantId: string, code: string): Promise<CtcComponentDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcComponentDefinition.findFirst({ where: { tenantId, code, deletedAt: null } }),
    );
  }

  findById(tenantId: string, id: string): Promise<CtcComponentDefinition | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcComponentDefinition.findFirst({ where: { tenantId, id, deletedAt: null } }),
    );
  }

  findByIds(tenantId: string, ids: string[]): Promise<CtcComponentDefinition[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ctcComponentDefinition.findMany({ where: { tenantId, id: { in: ids }, deletedAt: null } }),
    );
  }
}
