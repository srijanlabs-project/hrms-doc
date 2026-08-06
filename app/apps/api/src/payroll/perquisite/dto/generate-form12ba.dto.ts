import { IsString, Length } from "class-validator";

export class GenerateForm12BADto {
  @IsString()
  @Length(4, 10)
  financialYear!: string;
}
