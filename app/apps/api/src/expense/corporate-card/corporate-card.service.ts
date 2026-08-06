import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateCardTransactionDto } from "./dto/create-card-transaction.dto";
import type { CreateCorporateCardDto } from "./dto/create-corporate-card.dto";
import { CorporateCardRepository } from "./corporate-card.repository";

/**
 * "Corporate card reconciliation" catalog gap closure — CorporateCard is
 * reference master data; CorporateCardTransaction rows are admin-entered
 * (no live bank feed exists in this environment), then matched against
 * ExpenseClaim rows for reconciliation.
 */
@Injectable()
export class CorporateCardService {
  constructor(
    private readonly repository: CorporateCardRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async createCard(dto: CreateCorporateCardDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.createCard(tenantId, dto);
  }

  async listCards() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllCards(tenantId);
  }

  async recordTransaction(cardId: string, dto: CreateCardTransactionDto) {
    const { tenantId } = this.requireAuthenticated();
    const card = await this.repository.findCardById(tenantId, cardId);
    if (!card) {
      throw new NotFoundAppError("OBJ-CORPORATE-CARD", "Corporate card not found.");
    }
    return this.repository.createTransaction(tenantId, cardId, {
      transactionDate: new Date(dto.transactionDate),
      amount: dto.amount,
      merchant: dto.merchant,
    });
  }

  async listTransactions(status?: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findTransactions(tenantId, status);
  }

  async matchTransaction(transactionId: string, expenseClaimId: string) {
    const { tenantId } = this.requireAuthenticated();
    const transaction = await this.repository.findTransactionById(tenantId, transactionId);
    if (!transaction) {
      throw new NotFoundAppError("OBJ-CARD-TRANSACTION", "Card transaction not found.");
    }
    return this.repository.matchToClaim(tenantId, transactionId, expenseClaimId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
