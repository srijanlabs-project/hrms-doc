import { IsOptional, IsString, Length } from "class-validator";

/** `code` is deliberately not editable: it must keep matching the value in User.roles. */
export class UpdateRoleDefinitionDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;
}
