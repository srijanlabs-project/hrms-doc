import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Min, ValidateNested, Max } from "class-validator";

const BASES = ["PercentOfCTC", "PercentOfBasic", "FlatAmount", "Balancing"] as const;

export class CtcStructureTemplateComponentDto {
  @IsUUID()
  componentDefinitionId!: string;

  @IsIn(BASES)
  basis!: (typeof BASES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  value?: number;
}

export class CreateCtcStructureTemplateDto {
  @IsUUID()
  gradeId!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CtcStructureTemplateComponentDto)
  components!: CtcStructureTemplateComponentDto[];
}
