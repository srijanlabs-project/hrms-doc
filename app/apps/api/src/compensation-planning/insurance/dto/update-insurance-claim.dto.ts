import { IsIn, IsNumber, IsOptional, Min, Max } from "class-validator";

const STATUSES = ["UnderReview", "Approved", "Rejected", "Settled"] as const;

export class UpdateInsuranceClaimDto {
  @IsIn(STATUSES)
  status!: (typeof STATUSES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  settledAmount?: number;
}
