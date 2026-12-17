import { IsIn, IsInt, IsString, Length, Min, Max } from "class-validator";

const PAYOUT_TYPES = ["Bonus", "Incentive"] as const;

export class CreatePayoutCycleDto {
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear!: number;

  @IsString()
  @Length(2, 160)
  label!: string;

  @IsIn(PAYOUT_TYPES)
  payType!: (typeof PAYOUT_TYPES)[number];
}

export { PAYOUT_TYPES };
