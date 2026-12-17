import { IsNumber, Min, Max } from "class-validator";

export class SubmitAssessmentDto {
  @IsNumber()
  @Min(0)
  @Max(1_000_000) // bound: score
  score!: number;

  @IsNumber()
  @Min(1)
  @Max(1_000_000) // bound: score
  maxScore!: number;
}
