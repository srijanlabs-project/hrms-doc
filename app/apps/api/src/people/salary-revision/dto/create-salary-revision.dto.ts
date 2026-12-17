import { IsDateString, IsOptional, IsPositive, IsString, Length, Max } from "class-validator";

export class CreateSalaryRevisionDto {
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  proposedMonthlyBasic!: number;

  @IsDateString()
  effectiveDate!: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  reason?: string;
}
