import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsUUID, Min, ValidateNested, Max } from "class-validator";
import { CreateApprovalMatrixStepDto } from "./create-approval-matrix-step.dto";
import { APPROVAL_MATRIX_MATCH_SCOPES } from "./create-approval-matrix-rule.dto";

/**
 * Partial update. `workflowType` is deliberately not editable (in-flight approvals reference the
 * rule). Send `null` for minAmount/maxAmount to clear a band edge. `steps`, when present, replaces
 * the whole ordered step list — refused while requests are in flight on the rule.
 */
export class UpdateApprovalMatrixRuleDto {
  @IsOptional()
  @IsIn(APPROVAL_MATRIX_MATCH_SCOPES)
  matchScope?: (typeof APPROVAL_MATRIX_MATCH_SCOPES)[number];

  @IsOptional()
  @IsUUID()
  matchScopeId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  minAmount?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  maxAmount?: number | null;

  /** Archive a rule to stop it matching new requests without touching history. */
  @IsOptional()
  @IsIn(["Active", "Archived"])
  status?: "Active" | "Archived";

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateApprovalMatrixStepDto)
  steps?: CreateApprovalMatrixStepDto[];
}
