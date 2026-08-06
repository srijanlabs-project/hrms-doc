import { IsString, IsUUID, Length } from "class-validator";

export class SetCustomFieldValueDto {
  @IsUUID()
  definitionId!: string;

  @IsString()
  @Length(0, 2000)
  value!: string;
}
