import { Injectable } from "@nestjs/common";
import type { Prisma, ReleaseRecord } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ReleaseRecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.ReleaseRecordUncheckedCreateInput, "tenantId">): Promise<ReleaseRecord> {
    return this.prisma.withTenant(tenantId, (tx) => tx.releaseRecord.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<ReleaseRecord[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.releaseRecord.findMany({ where: { tenantId }, orderBy: { deployedAt: "desc" } }),
    );
  }

  updateStatus(tenantId: string, id: string, status: string): Promise<ReleaseRecord> {
    return this.prisma.withTenant(tenantId, (tx) => tx.releaseRecord.update({ where: { id }, data: { status } }));
  }
}
