import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, Length, ValidateNested } from "class-validator";

const SURVEY_TYPES = ["Standard", "Pulse"] as const;
const QUESTION_TYPES = ["Rating", "Text"] as const;

export class SurveyQuestionInput {
  @IsString()
  @Length(1, 500)
  text!: string;

  @IsIn(QUESTION_TYPES)
  type!: (typeof QUESTION_TYPES)[number];
}

export class CreateSurveyDto {
  @IsString()
  @Length(1, 150)
  title!: string;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  @IsOptional()
  @IsIn(SURVEY_TYPES)
  type?: (typeof SURVEY_TYPES)[number];

  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionInput)
  questions!: SurveyQuestionInput[];
}

export { QUESTION_TYPES };
