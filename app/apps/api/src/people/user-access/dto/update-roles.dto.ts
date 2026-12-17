import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsString, Length, Matches } from "class-validator";
import { ROLE_CODE_PATTERN } from "./provision-login.dto";

export class UpdateRolesDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  @Matches(ROLE_CODE_PATTERN, { each: true, message: "each role must be a role code (letters, digits, dot, dash, underscore)" })
  roles!: string[];
}
