import { IsDateString, IsOptional, IsString, Length, Matches } from "class-validator";

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class CreateRegularizationDto {
  /** The day to correct (YYYY-MM-DD, IST calendar day) — today or up to 31 days back. */
  @IsDateString()
  date!: string;

  @IsOptional()
  @Matches(TIME, { message: "inTime must be HH:mm (24-hour)." })
  inTime?: string;

  @IsOptional()
  @Matches(TIME, { message: "outTime must be HH:mm (24-hour)." })
  outTime?: string;

  @IsString()
  @Length(5, 500)
  reason!: string;
}

export class DecideRegularizationDto {
  @IsOptional()
  @IsString()
  @Length(1, 500)
  note?: string;
}
