import { IsNumber, IsString, Length, Max, Min } from "class-validator";
import { IsCalendarDate } from "../../../common/validators/calendar-date";

export class CreateTimesheetEntryDto {
  @IsCalendarDate({ withinYears: 2 })
  date!: string;

  /** 0.01 .. 16 hours in a day. */
  @IsNumber()
  @Min(0.01)
  @Max(16)
  hours!: number;

  @IsString()
  @Length(1, 120)
  activity!: string;
}
