import { IsIn, IsNumber, IsPositive, IsString, IsUUID, Length, Max } from "class-validator";

const PAY_TYPES = ["Bonus", "Incentive", "VariablePay"] as const;

export class CreateIncentiveBonusDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(PAY_TYPES)
  payType!: (typeof PAY_TYPES)[number];

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  amount!: number;

  @IsString()
  @Length(1, 500)
  reason!: string;
}

export { PAY_TYPES };
