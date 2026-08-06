import { IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

export class UpdateStatutorySettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumWageThreshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lwfEmployeeContribution?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lwfEmployerContribution?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  lwfFrequencyMonths?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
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
