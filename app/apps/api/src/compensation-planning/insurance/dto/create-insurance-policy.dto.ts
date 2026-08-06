import { IsDateString, IsIn, IsNumber, IsOptional, IsString, Length, Min } from "class-validator";

const POLICY_TYPES = ["GMC", "GPA", "GTL"] as const;

export class CreateInsurancePolicyDto {
  @IsIn(POLICY_TYPES)
  policyType!: (typeof POLICY_TYPES)[number];

  @IsString()
  @Length(1, 120)
  insurerName!: string;

  @IsString()
  @Length(1, 60)
  policyNumber!: string;

  @IsNumber()
  @Min(0)
  sumInsured!: number;

  @IsDateString()
  effectiveFrom!: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}
