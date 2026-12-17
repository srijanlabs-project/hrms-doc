import { IsInt, Min, Max } from "class-validator";

export class CreateCycleDto {
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear!: number;
}
