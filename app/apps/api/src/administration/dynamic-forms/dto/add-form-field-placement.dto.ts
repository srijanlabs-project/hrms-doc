import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Length, Min, Max } from "class-validator";

export class AddFormFieldPlacementDto {
  @IsUUID()
  customFieldDefinitionId!: string;

  @IsInt()
  @Min(0)
  @Max(100_000) // bound: ordering index
  sortOrder!: number;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  sectionLabel?: string;

  @IsOptional()
  @IsBoolean()
  isRequiredOverride?: boolean;
}
