import { IsIn, IsNumber, IsString, Length, Max, Min } from "class-validator";

const METRICS = ["ErrorRate", "AvgLatencyMs"];

export class CreateAlertRuleDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsIn(METRICS)
  metric!: string;

  @IsNumber()
  @Min(-1_000_000_000) @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  thresholdValue!: number;
}
