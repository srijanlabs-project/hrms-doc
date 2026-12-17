import { IsBoolean, IsOptional, IsString, Length } from "class-validator";

export class UpdateFormFieldPlacementDto {
  @IsOptional()
  @IsString()
  @Length(0, 120)
  sectionLabel?: string;

  /** `null` clears the override (falls back to the field's own required flag); IsOptional lets null through. */
  @IsOptional()
  @IsBoolean()
  isRequiredOverride?: boolean | null;
}
