import { IsIn, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";
import { IsCalendarDate, MaxDateSpanDays } from "../../common/validators/calendar-date";

const TRIP_TYPES = ["Business", "Training", "ClientVisit", "Relocation", "Emergency"] as const;

export class CreateTravelRequestDto {
  @IsIn(TRIP_TYPES)
  tripType!: (typeof TRIP_TYPES)[number];

  @IsString()
  @Length(1, 120)
  origin!: string;

  @IsString()
  @Length(1, 120)
  destination!: string;

  @IsCalendarDate({ withinYears: 2 })
  startDate!: string;

  /** A trip may not span more than 366 days. */
  @IsCalendarDate({ withinYears: 2 })
  @MaxDateSpanDays("startDate", 366)
  endDate!: string;

  /** INR 0.01 .. 1 crore. */
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(10_000_000)
  estimatedCost?: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  purpose?: string;
}
