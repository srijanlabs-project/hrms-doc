import { IsIn, IsNumber, IsString, Length } from "class-validator";

const METRICS = ["ErrorRate", "AvgLatencyMs"];

export class CreateAlertRuleDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsIn(METRICS)
  metric!: string;

  @IsNumber()
  thresholdValue!: number;
}
