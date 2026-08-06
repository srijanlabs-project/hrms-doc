import { IsArray, IsInt, IsUUID, Min, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

export class QuizAnswer {
  @IsUUID()
  questionId!: string;

  @IsInt()
  @Min(0)
  selectedOptionIndex!: number;
}

export class SubmitQuizDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuizAnswer)
  answers!: QuizAnswer[];
}
