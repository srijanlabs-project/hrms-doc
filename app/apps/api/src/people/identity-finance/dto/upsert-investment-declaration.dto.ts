import { IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from "class-validator";

export class UpsertInvestmentDeclarationDto {
  @IsString()
  @Length(4, 10)
  financialYear!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  section80C?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  section80D?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  section80G?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rentPaidMonthly?: number;

  @IsOptional()
  @IsBoolean()
  isMetroCity?: boolean;

  @IsOptional()
  @IsUUID()
  proofFileId?: string;
}
