import { IsInt, IsOptional, Max, Min } from "class-validator";

export class GenerateFiscalPeriodsDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  fiscalYear!: number;

  /** Defaults to Company.fiscalYearStartMonth's own default (April = 4) if not given. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  fiscalYearStartMonth?: number;
}
