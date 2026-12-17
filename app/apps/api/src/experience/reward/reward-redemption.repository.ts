import { Injectable } from "@nestjs/common";
import type { Prisma, RewardRedemption } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type RewardRedemptionWithItem = RewardRedemption & {
  rewardItem: { id: string; name: string; pointsCost: number };
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeAll = {
  rewardItem: { select: { id: true, name: true, pointsCost: true } },
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.RewardRedemptionInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class RewardRedemptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: { employeeId: string; rewardItemId: string; pointsSpent: number },
  ): Promise<RewardRedemptionWithItem> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.create({ data: { ...data, tenantId }, include: includeAll }),
    );
  }

  /**
   * Balance check + redemption insert in ONE transaction, serialised per employee with a transaction-scoped
   * advisory lock, so parallel redeem calls cannot each see the same balance and overspend points.
   */
  redeemAtomically(
    tenantId: string,
    employeeId: string,
    rewardItemId: string,
  ): Promise<{ ok: true; redemption: RewardRedemptionWithItem } | { ok: false; reason: "ITEM_UNAVAILABLE" } | { ok: false; reason: "INSUFFICIENT"; needed: number; available: number }> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"reward:" + employeeId}))`;
      const item = await tx.rewardCatalogItem.findFirst({ where: { id: rewardItemId, tenantId } });
      if (!item || !item.active) return { ok: false as const, reason: "ITEM_UNAVAILABLE" as const };
      const [received, spent] = await Promise.all([
        tx.recognition.aggregate({ where: { tenantId, toEmployeeId: employeeId }, _sum: { points: true } }),
        tx.rewardRedemption.aggregate({
          where: { tenantId, employeeId, status: { in: ["Requested", "Fulfilled"] } },
          _sum: { pointsSpent: true },
        }),
      ]);
      const available = (received._sum.points ?? 0) - (spent._sum.pointsSpent ?? 0);
      if (available < item.pointsCost) {
        return { ok: false as const, reason: "INSUFFICIENT" as const, needed: item.pointsCost, available };
      }
      const redemption = await tx.rewardRedemption.create({
        data: { tenantId, employeeId, rewardItemId, pointsSpent: item.pointsCost },
        include: includeAll,
      });
      return { ok: true as const, redemption };
    });
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<RewardRedemptionWithItem[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.findMany({ where: { tenantId, employeeId }, include: includeAll, orderBy: { createdAt: "desc" } }),
    );
  }

  findAllAdmin(tenantId: string): Promise<RewardRedemptionWithItem[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.findMany({ where: { tenantId }, include: includeAll, orderBy: { createdAt: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<RewardRedemptionWithItem | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.findFirst({ where: { id, tenantId }, include: includeAll }),
    );
  }

  async sumSpentPoints(tenantId: string, employeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.aggregate({
        where: { tenantId, employeeId, status: { in: ["Requested", "Fulfilled"] } },
        _sum: { pointsSpent: true },
      }),
    );
    return result._sum.pointsSpent ?? 0;
  }

  fulfill(tenantId: string, id: string, decisionNote?: string): Promise<Prisma.BatchPayload> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.updateMany({
        where: { id, tenantId, status: "Requested" },
        data: { status: "Fulfilled", fulfilledAt: new Date(), decisionNote },
      }),
    );
  }

  cancel(tenantId: string, id: string, decisionNote?: string): Promise<Prisma.BatchPayload> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.rewardRedemption.updateMany({
        where: { id, tenantId, status: "Requested" },
        data: { status: "Cancelled", cancelledAt: new Date(), decisionNote },
      }),
    );
  }
}
