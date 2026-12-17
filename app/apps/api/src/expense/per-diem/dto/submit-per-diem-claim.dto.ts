import { IsIn, IsInt, IsOptional, IsUUID, Max, Min, ValidateIf } from "class-validator";

const CATEGORIES = ["Domestic", "International", "Other"] as const;
const CITY_TIERS = ["Metro", "Tier1", "Tier2"] as const;

export class SubmitPerDiemClaimDto {
  /** HR-only override. For everyone else it is ignored beyond identifying the category; the policy is always resolved from the claimant's own grade/designation/department. */
  @IsOptional()
  @IsUUID()
  policyId?: string;

  /** Required when policyId is omitted. */
  @ValidateIf((dto: SubmitPerDiemClaimDto) => !dto.policyId)
  @IsIn(CATEGORIES)
  category?: (typeof CATEGORIES)[number];

  /** "City-classification per-diem tables" catalog gap closure — the city the trip is to, not the claimant's own grade/scope. Omit for today's tier-agnostic resolution. */
  @IsOptional()
  @IsIn(CITY_TIERS)
  cityTier?: (typeof CITY_TIERS)[number];

  @IsInt() @Min(1) @Max(90) numberOfDays!: number;
  @IsOptional() @IsUUID() travelRequestId?: string;
}
