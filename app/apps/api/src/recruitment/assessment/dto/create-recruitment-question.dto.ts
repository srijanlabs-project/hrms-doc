import { ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Length, Min, Max } from "class-validator";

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
  @Max(100) // bound: option index
  correctOptionIndex!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000) // bound: points
  points?: number;
}
