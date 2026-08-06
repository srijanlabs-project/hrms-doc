import { Injectable } from "@nestjs/common";
import type { CorporateCard, CorporateCardTransaction } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type CardTransactionWithCard = CorporateCardTransaction & {
  card: { id: string; cardLastFour: string; employeeId: string };
};

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CorporateCardRepository {
  constructor(private readonly prisma: PrismaService) {}

  createCard(tenantId: string, data: { employeeId: string; cardLastFour: string; issuer: string }): Promise<CorporateCard> {
    return this.prisma.withTenant(tenantId, (tx) => tx.corporateCard.create({ data: { ...data, tenantId } }));
  }

  findAllCards(tenantId: string): Promise<CorporateCard[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.corporateCard.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }));
  }

  findCardById(tenantId: string, id: string): Promise<CorporateCard | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.corporateCard.findFirst({ where: { id, tenantId } }));
  }

  createTransaction(
    tenantId: string,
    cardId: string,
    data: { transactionDate: Date; amount: number; merchant?: string },
  ): Promise<CorporateCardTransaction> {
    return this.prisma.withTenant(tenantId, (tx) => tx.corporateCardTransaction.create({ data: { ...data, tenantId, cardId } }));
  }

  findTransactions(tenantId: string, status?: string): Promise<CardTransactionWithCard[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.corporateCardTransaction.findMany({
        where: { tenantId, ...(status ? { status } : {}) },
        include: { card: { select: { id: true, cardLastFour: true, employeeId: true } } },
        orderBy: { transactionDate: "desc" },
      }),
    );
  }

  findTransactionById(tenantId: string, id: string): Promise<CorporateCardTransaction | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.corporateCardTransaction.findFirst({ where: { id, tenantId } }));
  }

  matchToClaim(tenantId: string, transactionId: string, expenseClaimId: string): Promise<CorporateCardTransaction> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.corporateCardTransaction.update({
        where: { id: transactionId },
        data: { status: "Matched", matchedExpenseClaimId: expenseClaimId },
      }),
    );
  }
}
