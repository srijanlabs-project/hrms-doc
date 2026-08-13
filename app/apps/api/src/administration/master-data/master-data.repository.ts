import { Injectable } from "@nestjs/common";
import type { MasterDataOption, MasterDataSet } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type MasterDataSetWithOptions = MasterDataSet & { options: MasterDataOption[] };

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class MasterDataRepository {
  constructor(private readonly prisma: PrismaService) {}

  createSet(tenantId: string, data: { key: string; label: string }): Promise<MasterDataSet> {
    return this.prisma.withTenant(tenantId, (tx) => tx.masterDataSet.create({ data: { ...data, tenantId } }));
  }

  findAllSets(tenantId: string): Promise<MasterDataSet[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.masterDataSet.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
    );
  }

  findSetByKey(tenantId: string, key: string): Promise<MasterDataSetWithOptions | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.masterDataSet.findFirst({
        where: { tenantId, key },
        include: { options: { orderBy: { sortOrder: "asc" } } },
      }),
    );
  }

  findSetById(tenantId: string, id: string): Promise<MasterDataSetWithOptions | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.masterDataSet.findFirst({
        where: { id, tenantId },
        include: { options: { orderBy: { sortOrder: "asc" } } },
      }),
    );
  }

  addOption(
    tenantId: string,
    masterDataSetId: string,
    data: { value: string; label: string; sortOrder?: number },
  ): Promise<MasterDataOption> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.masterDataOption.create({ data: { ...data, tenantId, masterDataSetId } }),
    );
  }

  removeOption(tenantId: string, masterDataSetId: string, optionId: string): Promise<void> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.masterDataOption.deleteMany({ where: { id: optionId, tenantId, masterDataSetId } });
    });
  }
}
