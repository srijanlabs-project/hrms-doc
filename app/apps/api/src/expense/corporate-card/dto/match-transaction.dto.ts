import { IsUUID } from "class-validator";

export class MatchTransactionDto {
  @IsUUID()
  expenseClaimId!: string;
}
