import { IsString, Length } from "class-validator";

export class GenerateForm16Dto {
  @IsString()
  @Length(4, 10)
  financialYear!: string;
}
