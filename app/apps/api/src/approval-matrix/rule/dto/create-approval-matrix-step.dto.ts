import { IsIn, IsInt, IsOptional, IsString, Min, Max } from "class-validator";

const STEP_TYPES = ["DirectManager", "SkipLevelManager", "Role"] as const;

export class CreateApprovalMatrixStepDto {
  @IsInt()
  @Min(1)
  @Max(1000) // bound: approval step index
  stepOrder!: number;

  @IsIn(STEP_TYPES)
  stepType!: (typeof STEP_TYPES)[number];

  /** Required when stepType is "Role" (e.g. "org_admin", "hr_ops"). */
  @IsOptional()
  @IsString()
  roleName?: string;
}

export { STEP_TYPES as APPROVAL_MATRIX_STEP_TYPES };
