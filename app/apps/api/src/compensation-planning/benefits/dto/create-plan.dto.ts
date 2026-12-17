import { IsIn, IsNumber, IsOptional, IsString, Length, Min, Max } from "class-validator";

const CATEGORIES = ["Insurance", "Retirement", "Wellness", "FlexAllowance"] as const;

export class CreateBenefitPlanDto {
  @IsString()
  @Length(2, 40)
  code!: string;

  @IsString()
  @Length(2, 160)
  name!: string;

  @IsIn(CATEGORIES)
  category!: (typeof CATEGORIES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  employerCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  employeeCost?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  maxAnnualAllocation?: number;
}
