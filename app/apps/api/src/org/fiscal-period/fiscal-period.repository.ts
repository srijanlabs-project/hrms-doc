import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** "Fiscal calendar" catalog gap closure — data access only. */
@Injectable()
export class FiscalPeriodRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.fiscalPeriod.findMany({ where: { tenantId }, orderBy: { startDate: "asc" } }),
    );
  }

  async createMany(tenantId: string, rows: Omit<Prisma.FiscalPeriodUncheckedCreateInput, "tenantId">[]) {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.fiscalPeriod.createMany({ data: rows.map((row) => ({ ...row, tenantId })), skipDuplicates: true }),
    );
    return this.findAll(tenantId);
  }
}
