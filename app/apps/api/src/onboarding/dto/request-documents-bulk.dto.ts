import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Length } from "class-validator";

export class RequestDocumentsBulkDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @Length(1, 120, { each: true })
  documentTypes!: string[];
}
