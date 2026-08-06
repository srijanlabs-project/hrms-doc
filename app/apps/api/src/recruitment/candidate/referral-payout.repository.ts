import { Injectable } from "@nestjs/common";
import type { ReferralPayout } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ReferralPayoutRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Referred candidates whose application reached "Hired" but have no payout row yet. */
  findEligibleCandidates(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.candidate.findMany({
        where: {
          tenantId,
          source: "Referral",
          referredByEmployeeId: { not: null },
          referralPayout: null,
          applications: { some: { stage: "Hired" } },
        },
        include: {
          referredByEmployee: { select: { id: true, legalName: true } },
          applications: { where: { stage: "Hired" }, select: { id: true, requisitionId: true } },
        },
      }),
    );
  }

  findAll(tenantId: string): Promise<(ReferralPayout & { candidate: { fullName: string; email: string } })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.referralPayout.findMany({
        where: { tenantId },
        include: { candidate: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<ReferralPayout | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.referralPayout.findFirst({ where: { id, tenantId } }));
  }

  create(
    tenantId: string,
    data: { candidateId: string; referredByEmployeeId: string; bonusAmount: number },
  ): Promise<ReferralPayout> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.referralPayout.create({ data: { tenantId, status: "Eligible", ...data } }),
    );
  }

  markPaid(tenantId: string, id: string, paidByUserId: string): Promise<ReferralPayout> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.referralPayout.update({ where: { id }, data: { status: "Paid", paidAt: new Date(), paidByUserId } }),
    );
  }
}
