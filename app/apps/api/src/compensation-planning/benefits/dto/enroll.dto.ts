import { IsDateString, IsNumber, IsOptional, IsUUID, Min, Max } from "class-validator";

export class EnrollBenefitDto {
  @IsUUID()
  benefitPlanId!: string;

  @IsDateString()
  effectiveDate!: string;

  /** Required for FlexAllowance plans — the employee's chosen annual allocation. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  allocatedAmount?: number;
}
