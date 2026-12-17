import { IsOptional, IsString, Length } from "class-validator";

/** `code` is deliberately not editable: it is the key @RequiresPermission() routes look the permission up by. */
export class UpdatePermissionDefinitionDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  category?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;
}
