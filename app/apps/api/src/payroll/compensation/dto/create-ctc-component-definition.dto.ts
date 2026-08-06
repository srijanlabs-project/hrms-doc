import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Length } from "class-validator";

const CALCULATION_BASES = ["FlatAmount", "PercentOfBasic", "PercentOfCTC"] as const;

export class CreateCtcComponentDefinitionDto {
  @IsString()
  @Length(1, 30)
  code!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsIn(CALCULATION_BASES)
  calculationBasis!: (typeof CALCULATION_BASES)[number];

  @IsOptional()
  @IsInt()
  sequence?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
