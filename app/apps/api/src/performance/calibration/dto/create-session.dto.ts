import { IsInt, IsString, Length, Min, Max } from "class-validator";

export class CreateCalibrationSessionDto {
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear!: number;

  @IsString()
  @Length(2, 80)
  cohortLabel!: string;
}
