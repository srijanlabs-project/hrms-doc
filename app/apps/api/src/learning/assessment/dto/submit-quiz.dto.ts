import { IsArray, IsInt, IsUUID, Min, ValidateNested, Max } from "class-validator";
import { Type } from "class-transformer";

export class QuizAnswer {
  @IsUUID()
  questionId!: string;

  @IsInt()
  @Min(0)
  @Max(100) // bound: option index
  selectedOptionIndex!: number;
}

export class SubmitQuizDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuizAnswer)
  answers!: QuizAnswer[];
}
