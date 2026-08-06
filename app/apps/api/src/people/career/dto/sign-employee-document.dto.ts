import { IsString, Length } from "class-validator";

export class SignEmployeeDocumentDto {
  @IsString()
  @Length(2, 160)
  typedFullName!: string;
}
