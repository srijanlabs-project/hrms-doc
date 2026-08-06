import { IsNumber, IsOptional, Max, Min } from "class-validator";

export class ApproveLoanAdvanceRequestDto {
  /** Annual %. Omit for an interest-free loan/advance (unchanged default behavior). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  interestRatePercent?: number;
}
