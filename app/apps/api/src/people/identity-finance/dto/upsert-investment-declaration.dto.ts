import { IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Length, Min, Max } from "class-validator";

export class UpsertInvestmentDeclarationDto {
  @IsString()
  @Length(4, 10)
  financialYear!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  section80C?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  section80D?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  section80G?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  rentPaidMonthly?: number;

  @IsOptional()
  @IsBoolean()
  isMetroCity?: boolean;

  @IsOptional()
  @IsUUID()
  proofFileId?: string;
}
