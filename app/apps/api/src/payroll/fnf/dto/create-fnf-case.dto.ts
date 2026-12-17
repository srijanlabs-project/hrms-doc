import { IsInt, IsNumber, IsOptional, IsUUID, Min, Max } from "class-validator";

export class CreateFnfCaseDto {
  @IsUUID()
  employeeId!: string;

  /** Required notice-period days minus days actually served — admin-entered, recovered at (monthlyBasic / 30) per day. Omit or 0 when the employee served their full notice period. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650) // bound: days
  noticePeriodShortfallDays?: number;

  /** "F&F statement PDF" gap closure — admin-entered, no automatic computation source exists for either today. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  exGratiaAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  ltaAmount?: number;
}
