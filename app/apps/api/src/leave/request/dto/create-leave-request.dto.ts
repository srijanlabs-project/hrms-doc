import { IsIn, IsOptional, IsString, Length } from "class-validator";
import { IsCalendarDate, MaxDateSpanDays } from "../../../common/validators/calendar-date";

/** Maternity/Paternity added — "Maternity Benefit Act (26-week) + paternity statutory leave types" catalog gap closure. Real entitlement days are configured per-tenant via LeavePolicy.annualDays, same as every other type here. */
const LEAVE_TYPES = ["Annual", "Casual", "Sick", "Comp Off", "Maternity", "Paternity"] as const;
const HALF_DAY_PORTIONS = ["FirstHalf", "SecondHalf"] as const;

export class CreateLeaveRequestDto {
  @IsIn(LEAVE_TYPES)
  leaveType!: (typeof LEAVE_TYPES)[number];

  /** Real YYYY-MM-DD date within 2 years of today (rejects 2026-02-30 and 0000-01-01 / 9999-12-31). */
  @IsCalendarDate({ withinYears: 2 })
  startDate!: string;

  /** Same window as startDate; the leave span may not exceed 366 days. */
  @IsCalendarDate({ withinYears: 2 })
  @MaxDateSpanDays("startDate", 366)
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
