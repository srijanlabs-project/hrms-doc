import { IsString, IsUUID, Length } from "class-validator";

export class CreateIdentityDocumentChangeRequestDto {
  @IsUUID()
  identityDocumentId!: string;

  @IsString()
  @Length(1, 40)
  documentNumber!: string;
}
