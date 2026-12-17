import { IsInt, IsOptional, IsString, Length, Min, Max } from "class-validator";

export class CreateDisasterRecoveryPlanDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(100_000) // bound: hours
  rpoHours!: number;

  @IsInt()
  @Min(0)
  @Max(100_000) // bound: hours
  rtoHours!: number;

  @IsOptional()
  @IsString()
  @Length(0, 4000)
  runbookNotes?: string;
}
