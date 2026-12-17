import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CorporateCardService } from "./corporate-card.service";
import { CreateCardTransactionDto } from "./dto/create-card-transaction.dto";
import { CreateCorporateCardDto } from "./dto/create-corporate-card.dto";
import { MatchTransactionDto } from "./dto/match-transaction.dto";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/** "Corporate card reconciliation" catalog gap closure. HTTP only — no business logic. */
@Controller("expense/corporate-cards")
@Roles("org_admin", "hr_ops")
export class CorporateCardController {
  constructor(private readonly service: CorporateCardService) {}

  @Post()
  @HttpCode(201)
  async createCard(@Body() dto: CreateCorporateCardDto) {
    return { data: await this.service.createCard(dto) };
  }

  @Get()
  async listCards() {
    return { data: await this.service.listCards() };
  }

  @Post(":cardId/transactions")
  @HttpCode(201)
  async recordTransaction(@Param("cardId", new StrictUuidPipe({ field: "cardId" })) cardId: string, @Body() dto: CreateCardTransactionDto) {
    return { data: await this.service.recordTransaction(cardId, dto) };
  }

  @Get("transactions")
  async listTransactions(@Query("status", new StrictStringPipe({ field: "status", optional: true, maxLength: 30 })) status?: string) {
    return { data: await this.service.listTransactions(status) };
  }

  @Post("transactions/:transactionId/match")
  @HttpCode(200)
  async matchTransaction(@Param("transactionId", new StrictUuidPipe({ field: "transactionId" })) transactionId: string, @Body() dto: MatchTransactionDto) {
    return { data: await this.service.matchTransaction(transactionId, dto.expenseClaimId) };
  }
}
