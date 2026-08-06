import { IsBoolean, IsOptional, IsString, Length } from "class-validator";

export class CreateRoleDefinitionDto {
  @IsString()
  @Length(1, 60)
  code!: string;

  @IsString()
  @Length(1, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isSystemRole?: boolean;
}
