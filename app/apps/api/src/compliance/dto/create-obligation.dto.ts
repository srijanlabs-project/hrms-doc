import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from "class-validator";

/**
 * ShopsAndEstablishment | Factory | CountrySpecific were previously only
 * reachable via the generic "Custom" bucket (see compliance.module.ts's
 * comment) — first-class categories close that catalog gap so these show up
 * distinctly in compliance dashboards/filters instead of blending into
 * every other ad hoc obligation.
 */
const CATEGORIES = ["PF", "ESIC", "TDS", "PT", "ShopsAndEstablishment", "Factory", "CountrySpecific", "Custom"] as const;

export class CreateObligationDto {
  @IsString()
  @Length(1, 20)
  code!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsIn(CATEGORIES)
  category!: (typeof CATEGORIES)[number];

  @IsInt()
  @Min(1)
  @Max(28)
  dueDayOfMonth!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  reminderDaysBefore?: number;
}
