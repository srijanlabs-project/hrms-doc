import { IsInt, IsUUID, Min, Max } from "class-validator";

export class CreateFeedbackCampaignDto {
  @IsUUID()
  subjectEmployeeId!: string;

  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  cycleYear!: number;
}
