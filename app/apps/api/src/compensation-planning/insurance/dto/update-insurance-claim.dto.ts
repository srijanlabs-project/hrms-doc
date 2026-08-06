import { IsIn, IsNumber, IsOptional, Min } from "class-validator";

const STATUSES = ["UnderReview", "Approved", "Rejected", "Settled"] as const;

export class UpdateInsuranceClaimDto {
  @IsIn(STATUSES)
  status!: (typeof STATUSES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  settledAmount?: number;
}
