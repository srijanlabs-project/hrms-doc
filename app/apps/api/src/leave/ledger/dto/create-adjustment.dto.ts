import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Min, Max } from "class-validator";

const LEAVE_TYPES = ["Annual", "Casual", "Sick"] as const;

export class CreateAdjustmentDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(LEAVE_TYPES)
  leaveType!: (typeof LEAVE_TYPES)[number];

  /** Signed — positive credits the balance, negative debits it. */
  @IsNumber()
  @Min(-366) @Max(366) // bound: days in a year
  amountDays!: number;

  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear?: number;

  @IsString()
  @Length(2, 300)
  reason!: string;
}
