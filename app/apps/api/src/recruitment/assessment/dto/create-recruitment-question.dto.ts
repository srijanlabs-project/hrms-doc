import { ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Length, Min } from "class-validator";

export class CreateRecruitmentQuestionDto {
  @IsString()
  @Length(1, 500)
  questionText!: string;

  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  options!: string[];

  @IsInt()
  @Min(0)
  correctOptionIndex!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  points?: number;
}
