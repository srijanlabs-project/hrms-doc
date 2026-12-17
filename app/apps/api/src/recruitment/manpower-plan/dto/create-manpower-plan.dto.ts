import { IsInt, IsOptional, IsPositive, IsString, IsUUID, Max, Min } from "class-validator";

export class CreateManpowerPlanDto {
  @IsUUID()
  departmentId!: string;

  @IsInt()
  @Min(2020)
  @Max(2100)
  periodYear!: number;

  @IsInt()
  @IsPositive()
  @Max(100_000) // bound: headcount
  approvedHeadcount!: number;

  @IsOptional()
  @IsString()
  justification?: string;
}
