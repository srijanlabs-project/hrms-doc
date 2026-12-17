import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

const RUN_TYPES = ["Regular", "OffCycle"] as const;

export class CreatePayrollRunDto {
  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  periodMonth!: number;

  /** Defaults to "Regular" (today's only case) — "OffCycle" runs can coexist with the Regular run for the same period. */
  @IsOptional()
  @IsIn(RUN_TYPES)
  runType?: (typeof RUN_TYPES)[number];
}
