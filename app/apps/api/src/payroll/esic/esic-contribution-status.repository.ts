import { Injectable } from "@nestjs/common";
import type { EsicContributionStatus } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class EsicContributionStatusRepository {
  constructor(private readonly prisma: PrismaService) {}

  findForEmployeeIds(tenantId: string, employeeIds: string[]): Promise<EsicContributionStatus[]> {
    if (employeeIds.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.esicContributionStatus.findMany({ where: { tenantId, employeeId: { in: employeeIds } } }),
    );
  }

  upsertLockedInUntil(tenantId: string, employeeId: string, lockedInUntil: Date): Promise<EsicContributionStatus> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.esicContributionStatus.upsert({
        where: { employeeId },
        create: { tenantId, employeeId, lockedInUntil },
        update: { lockedInUntil },
      }),
    );
  }
}
