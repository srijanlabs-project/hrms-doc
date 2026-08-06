import { IsOptional, IsString, Length } from "class-validator";

export class DecideIdentityDocumentChangeRequestDto {
  @IsOptional()
  @IsString()
  @Length(0, 500)
  note?: string;
}
