import { IsOptional, IsString, Length } from "class-validator";

export class RejectEmployeeDocumentDto {
  @IsOptional()
  @IsString()
  @Length(0, 500)
  reviewNote?: string;
}
