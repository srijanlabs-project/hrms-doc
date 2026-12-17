import { IsIn, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";
import { IsCalendarDate } from "../../../common/validators/calendar-date";

const SETTLEMENT_TYPES = ["Payable", "CompOff"] as const;

export class CreateOvertimeRequestDto {
  @IsCalendarDate({ withinYears: 2 })
  date!: string;

  /** 0.01 .. 16 hours in a day. */
  @IsNumber()
  @Min(0.01)
  @Max(16)
  hoursRequested!: number;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  reason?: string;

  @IsOptional()
  @IsIn(SETTLEMENT_TYPES)
  settlementType?: (typeof SETTLEMENT_TYPES)[number];
}

export { SETTLEMENT_TYPES };
