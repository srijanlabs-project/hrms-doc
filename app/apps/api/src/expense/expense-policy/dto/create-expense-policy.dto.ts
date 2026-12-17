import { Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Max, Min, ValidateNested } from "class-validator";

const SCOPES = ["Tenant", "Grade", "Designation", "Department"] as const;
const TRAVEL_CLASSES = ["Economy", "PremiumEconomy", "Business", "First"] as const;

export class ExpensePolicyCategoryCapDto {
  @IsString()
  category!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  maxAmount!: number;
}

export class CreateExpensePolicyDto {
  /** Defaults to "Tenant" (no restriction beyond whole-company) when omitted. */
  @IsOptional()
  @IsIn(SCOPES)
  scope?: (typeof SCOPES)[number];

  /** Required when scope is Grade/Designation/Department; ignored for Tenant. */
  @IsOptional()
  @IsUUID()
  scopeId?: string;

  @IsOptional()
  @IsIn(TRAVEL_CLASSES)
  maxTravelClass?: (typeof TRAVEL_CLASSES)[number];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  maxHotelStarRating?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpensePolicyCategoryCapDto)
  categoryCaps?: ExpensePolicyCategoryCapDto[];
}

export { SCOPES as EXPENSE_POLICY_SCOPES, TRAVEL_CLASSES };
