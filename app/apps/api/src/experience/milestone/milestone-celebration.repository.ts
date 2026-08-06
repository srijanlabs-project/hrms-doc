import { Injectable } from "@nestjs/common";
import type { MilestoneCelebration } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type MilestoneCelebrationWithEmployee = MilestoneCelebration & {
  employee: { id: string; legalName: string; employeeCode: string };
};

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class MilestoneCelebrationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createIfNew(
    tenantId: string,
    data: { employeeId: string; milestoneType: string; milestoneYears?: number; celebratedOn: Date; message: string },
  ): Promise<MilestoneCelebration | null> {
    try {
      return await this.prisma.withTenant(tenantId, (tx) => tx.milestoneCelebration.create({ data: { ...data, tenantId } }));
    } catch {
      // Unique [employeeId, milestoneType, celebratedOn] violation — already celebrated today, a no-op re-run.
      return null;
    }
  }

  findRecent(tenantId: string, sinceDaysAgo = 30): Promise<MilestoneCelebrationWithEmployee[]> {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - sinceDaysAgo);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.milestoneCelebration.findMany({
        where: { tenantId, celebratedOn: { gte: since } },
        include: { employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { celebratedOn: "desc" },
      }),
    );
  }
}
