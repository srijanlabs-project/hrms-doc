import { IsBoolean, IsIn, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Length, Min, Max } from "class-validator";

const LEAVE_TYPES = ["Annual", "Casual", "Sick", "Comp Off", "Maternity", "Paternity"] as const;
const SCOPES = ["Tenant", "Grade", "Designation", "Department"] as const;
const ACCRUAL_FREQUENCIES = ["Monthly", "Annual"] as const;

export class CreateLeavePolicyDto {
  @IsIn(LEAVE_TYPES)
  leaveType!: (typeof LEAVE_TYPES)[number];

  @IsString()
  @Length(2, 60)
  name!: string;

  @IsNumber()
  @IsPositive()
  @Max(366) // bound: days in a year
  annualDays!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(366) // bound: days in a year
  carryForwardCapDays?: number;

  @IsOptional()
  @IsBoolean()
  sandwichRuleEnabled?: boolean;

  /** Defaults to "Tenant" (today's flat behavior) when omitted. */
  @IsOptional()
  @IsIn(SCOPES)
  scope?: (typeof SCOPES)[number];

  /** Required when scope is Grade/Designation/Department; ignored for Tenant. */
  @IsOptional()
  @IsUUID()
  scopeId?: string;

  /** "Policy draft -> publish -> versioning workflow" catalog gap closure — true creates the row as an unpublished Draft (findEffective ignores it) instead of immediately-live Active (the default, unchanged). */
  @IsOptional()
  @IsBoolean()
  asDraft?: boolean;

  /** "Real accrual model" catalog gap closure — omit for today's live-proration-only behavior (unchanged). */
  @IsOptional()
  @IsIn(ACCRUAL_FREQUENCIES)
  accrualFrequency?: (typeof ACCRUAL_FREQUENCIES)[number];

  /** Required when accrualFrequency is set. */
  @IsOptional()
  @IsNumber()
  @IsPositive()
  @Max(366) // bound: days in a year
  accrualDaysPerPeriod?: number;
}

export { SCOPES as LEAVE_POLICY_SCOPES, LEAVE_TYPES, ACCRUAL_FREQUENCIES };
