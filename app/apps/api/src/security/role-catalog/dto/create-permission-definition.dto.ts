import { IsOptional, IsString, Length } from "class-validator";

export class CreatePermissionDefinitionDto {
  @IsString()
  @Length(1, 120)
  code!: string;

  @IsString()
  @Length(1, 120)
  name!: string;

  @IsString()
  @Length(1, 60)
  category!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;
}
