import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsUUID, Min, ValidateNested, Max } from "class-validator";
import { CreateApprovalMatrixStepDto } from "./create-approval-matrix-step.dto";

const WORKFLOW_TYPES = ["LeaveApproval", "ExpenseApproval"] as const;
const MATCH_SCOPES = ["Tenant", "Grade", "Designation"] as const;

export class CreateApprovalMatrixRuleDto {
  @IsIn(WORKFLOW_TYPES)
  workflowType!: (typeof WORKFLOW_TYPES)[number];

  /** Defaults to "Tenant" (matches every requester) when omitted. */
  @IsOptional()
  @IsIn(MATCH_SCOPES)
  matchScope?: (typeof MATCH_SCOPES)[number];

  /** Required when matchScope is Grade/Designation; ignored for Tenant. */
  @IsOptional()
  @IsUUID()
  matchScopeId?: string;

  /** Ignored for LeaveApproval — amount-band gating only applies to ExpenseApproval. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  minAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  maxAmount?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateApprovalMatrixStepDto)
  steps!: CreateApprovalMatrixStepDto[];
}

export { WORKFLOW_TYPES as APPROVAL_MATRIX_WORKFLOW_TYPES, MATCH_SCOPES as APPROVAL_MATRIX_MATCH_SCOPES };
