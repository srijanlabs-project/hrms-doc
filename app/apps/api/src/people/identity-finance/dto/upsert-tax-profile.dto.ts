import { IsIn, IsOptional, IsString, Length } from "class-validator";

const TAX_REGIMES = ["Old", "New"] as const;

export class UpsertTaxProfileDto {
  @IsOptional()
  @IsString()
  @Length(0, 20)
  panNumber?: string;

  @IsOptional()
  @IsIn(TAX_REGIMES)
  taxRegime?: (typeof TAX_REGIMES)[number];

  /** The financial year (e.g. "2026-27") this regime choice is elected for — required whenever taxRegime is set, since India locks the election per FY. */
  @IsOptional()
  @IsString()
  @Length(4, 10)
  regimeElectedForFy?: string;

  @IsOptional()
  @IsString()
  @Length(0, 80)
  taxResidencyCountry?: string;
}
