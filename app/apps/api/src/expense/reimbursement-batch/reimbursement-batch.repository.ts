import { Injectable } from "@nestjs/common";
import type { ExpenseReimbursementBatch } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ReimbursementBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, periodLabel: string): Promise<ExpenseReimbursementBatch> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseReimbursementBatch.create({ data: { tenantId, periodLabel } }),
    );
  }

  findAll(tenantId: string): Promise<ExpenseReimbursementBatch[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseReimbursementBatch.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<ExpenseReimbursementBatch | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.expenseReimbursementBatch.findFirst({ where: { id, tenantId } }));
  }

  /** Only Approved, unbatched claims are eligible — returns the count actually attached. */
  async addEligibleClaims(tenantId: string, batchId: string, claimIds: string[]): Promise<number> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const result = await tx.expenseClaim.updateMany({
        where: { id: { in: claimIds }, tenantId, status: "Approved", reimbursementBatchId: null },
        data: { reimbursementBatchId: batchId },
      });
      if (result.count > 0) {
        const agg = await tx.expenseClaim.aggregate({
          where: { tenantId, reimbursementBatchId: batchId },
          _sum: { amount: true },
          _count: { _all: true },
        });
        await tx.expenseReimbursementBatch.update({
          where: { id: batchId },
          data: { totalAmount: agg._sum.amount ?? 0, claimCount: agg._count._all },
        });
      }
      return result.count;
    });
  }

  markProcessed(tenantId: string, id: string): Promise<ExpenseReimbursementBatch> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseReimbursementBatch.update({ where: { id }, data: { status: "Processed", processedAt: new Date() } }),
    );
  }

  async markPaid(tenantId: string, id: string): Promise<ExpenseReimbursementBatch> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const now = new Date();
      await tx.expenseClaim.updateMany({
        where: { tenantId, reimbursementBatchId: id },
        data: { status: "Paid", paidAt: now },
      });
      return tx.expenseReimbursementBatch.update({ where: { id }, data: { status: "Paid", paidAt: now } });
    });
  }
}
