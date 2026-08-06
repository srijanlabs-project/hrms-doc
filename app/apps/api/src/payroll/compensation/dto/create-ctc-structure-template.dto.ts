import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Min, ValidateNested } from "class-validator";

const BASES = ["PercentOfCTC", "PercentOfBasic", "FlatAmount", "Balancing"] as const;

export class CtcStructureTemplateComponentDto {
  @IsUUID()
  componentDefinitionId!: string;

  @IsIn(BASES)
  basis!: (typeof BASES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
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
