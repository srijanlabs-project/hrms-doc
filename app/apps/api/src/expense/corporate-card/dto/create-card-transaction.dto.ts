import { IsDateString, IsNumber, IsOptional, IsString, Length, Min } from "class-validator";

export class CreateCardTransactionDto {
  @IsDateString()
  transactionDate!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  merchant?: string;
}
