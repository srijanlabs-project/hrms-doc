import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsInt, IsString, Min, ValidateNested, Max } from "class-validator";

export class TestAnswer {
  @IsString()
  questionId!: string;

  @IsInt()
  @Min(0)
  @Max(100) // bound: option index
  selectedOptionIndex!: number;
}

export class SubmitTestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TestAnswer)
  answers!: TestAnswer[];
}
