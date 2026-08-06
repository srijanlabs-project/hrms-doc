import { Injectable } from "@nestjs/common";
import type { AbacRule, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class AbacRuleRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.AbacRuleUncheckedCreateInput, "tenantId">): Promise<AbacRule> {
    return this.prisma.withTenant(tenantId, (tx) => tx.abacRule.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<AbacRule[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.abacRule.findMany({ where: { tenantId }, orderBy: { resourceType: "asc" } }));
  }

  async delete(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.abacRule.deleteMany({ where: { id, tenantId } }));
  }
}
