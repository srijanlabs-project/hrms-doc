import { IsDateString, IsIn, IsOptional, IsString, Length } from "class-validator";

/** Maternity/Paternity added — "Maternity Benefit Act (26-week) + paternity statutory leave types" catalog gap closure. Real entitlement days are configured per-tenant via LeavePolicy.annualDays, same as every other type here. */
const LEAVE_TYPES = ["Annual", "Casual", "Sick", "Comp Off", "Maternity", "Paternity"] as const;
const HALF_DAY_PORTIONS = ["FirstHalf", "SecondHalf"] as const;

export class CreateLeaveRequestDto {
  @IsIn(LEAVE_TYPES)
  leaveType!: (typeof LEAVE_TYPES)[number];

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  /** Only valid when startDate === endDate — overrides the computed 1-day count to 0.5. */
  @IsOptional()
  @IsIn(HALF_DAY_PORTIONS)
  halfDayPortion?: (typeof HALF_DAY_PORTIONS)[number];

  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;
}
