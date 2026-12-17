import { IsIn, IsOptional, IsPositive, IsUUID, Max } from "class-validator";

const CATEGORIES = ["Domestic", "International", "Other"] as const;
const SCOPES = ["Tenant", "Grade", "Designation", "Department"] as const;
const CITY_TIERS = ["Metro", "Tier1", "Tier2"] as const;

export class CreatePerDiemPolicyDto {
  @IsIn(CATEGORIES) category!: (typeof CATEGORIES)[number];
  @IsPositive() @Max(1_000_000_000) dailyRate!: number;

  /** Defaults to "Tenant" (today's flat behavior) when omitted. */
  @IsOptional()
  @IsIn(SCOPES)
  scope?: (typeof SCOPES)[number];

  /** Required when scope is Grade/Designation/Department; ignored for Tenant. */
  @IsOptional()
  @IsUUID()
  scopeId?: string;

  /** "City-classification per-diem tables" catalog gap closure — omit for today's tier-agnostic behavior. */
  @IsOptional()
  @IsIn(CITY_TIERS)
  cityTier?: (typeof CITY_TIERS)[number];
}

export { CATEGORIES as PER_DIEM_CATEGORIES, SCOPES as PER_DIEM_POLICY_SCOPES, CITY_TIERS as PER_DIEM_CITY_TIERS };
