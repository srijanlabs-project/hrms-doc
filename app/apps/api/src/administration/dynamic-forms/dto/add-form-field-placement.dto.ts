import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Length, Min } from "class-validator";

export class AddFormFieldPlacementDto {
  @IsUUID()
  customFieldDefinitionId!: string;

  @IsInt()
  @Min(0)
  sortOrder!: number;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  sectionLabel?: string;

  @IsOptional()
  @IsBoolean()
  isRequiredOverride?: boolean;
}
