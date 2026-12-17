import { IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

export class UpdateStatutorySettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  minimumWageThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  lwfEmployeeContribution?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  lwfEmployerContribution?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120) // bound: months
  lwfFrequencyMonths?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  bonusEligibilityCeiling?: number;

  /** Payment of Bonus Act, 1965 — statutory range is 8.33% (minimum) to 20% (maximum). */
  @IsOptional()
  @IsNumber()
  @Min(8.33)
  @Max(20)
  bonusPercent?: number;

  @IsOptional()
  @IsString()
  @Length(0, 10)
  tanNumber?: string;
}
