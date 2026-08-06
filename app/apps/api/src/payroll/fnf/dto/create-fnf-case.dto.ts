import { IsInt, IsNumber, IsOptional, IsUUID, Min } from "class-validator";

export class CreateFnfCaseDto {
  @IsUUID()
  employeeId!: string;

  /** Required notice-period days minus days actually served — admin-entered, recovered at (monthlyBasic / 30) per day. Omit or 0 when the employee served their full notice period. */
  @IsOptional()
  @IsInt()
  @Min(0)
  noticePeriodShortfallDays?: number;

  /** "F&F statement PDF" gap closure — admin-entered, no automatic computation source exists for either today. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  exGratiaAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ltaAmount?: number;
}
