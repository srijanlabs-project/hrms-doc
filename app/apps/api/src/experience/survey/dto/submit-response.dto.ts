import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUUID, MaxLength, ValidateNested, Max } from "class-validator";

export const SURVEY_TEXT_MAX_LENGTH = 2000;

export class SurveyAnswerInput {
  @IsUUID()
  questionId!: string;

  /** Only for Rating questions — integer within the 1..5 scale (re-checked against the question type in SurveyService). */
  @IsOptional()
  @IsInt()
  @Max(100) // bound: rating scale
  ratingValue?: number;

  /** Only for Text questions. */
  @IsOptional()
  @IsString()
  @MaxLength(SURVEY_TEXT_MAX_LENGTH)
  textValue?: string;
}

export class SubmitSurveyResponseDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SurveyAnswerInput)
  answers!: SurveyAnswerInput[];
}
