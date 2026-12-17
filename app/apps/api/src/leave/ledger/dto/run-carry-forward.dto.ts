import { IsInt, Min, Max } from "class-validator";

export class RunCarryForwardDto {
  /** The year whose unused balance is being carried into fromYear + 1. */
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  fromYear!: number;
}
