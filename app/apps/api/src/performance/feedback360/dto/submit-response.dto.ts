import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export class SubmitFeedback360ResponseDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  strengths?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  developmentAreas?: string;
}
