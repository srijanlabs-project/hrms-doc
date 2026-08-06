import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Max, Min, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

const RECOMMENDATIONS = ["StrongHire", "Hire", "NoHire", "StrongNoHire"] as const;

export class CompetencyScoreInput {
  @IsString()
  @Length(1, 80)
  competencyName!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;
}

export class SubmitPanelistScoreDto {
  @IsIn(RECOMMENDATIONS)
  recommendation!: (typeof RECOMMENDATIONS)[number];

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  comments?: string;

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CompetencyScoreInput)
  scores!: CompetencyScoreInput[];
}
