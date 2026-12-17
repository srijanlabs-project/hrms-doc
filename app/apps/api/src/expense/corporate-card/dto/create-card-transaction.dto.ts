import { IsDateString, IsNumber, IsOptional, IsString, Length, Min, Max } from "class-validator";

export class CreateCardTransactionDto {
  @IsDateString()
  transactionDate!: string;

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  amount!: number;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  merchant?: string;
}
