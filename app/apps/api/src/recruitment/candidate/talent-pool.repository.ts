import { Injectable } from "@nestjs/common";
import type { TalentPoolTag } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class TalentPoolRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { candidateId: string; tag: string; addedByUserId: string }): Promise<TalentPoolTag> {
    return this.prisma.withTenant(tenantId, (tx) => tx.talentPoolTag.create({ data: { tenantId, ...data } }));
  }

  findForCandidate(tenantId: string, candidateId: string): Promise<TalentPoolTag[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.talentPoolTag.findMany({ where: { tenantId, candidateId }, orderBy: { createdAt: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<TalentPoolTag | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.talentPoolTag.findFirst({ where: { id, tenantId } }));
  }

  async delete(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.talentPoolTag.deleteMany({ where: { id, tenantId } }));
  }
}
