import { IsInt, IsOptional, IsString, Length, Min } from "class-validator";

export class CreateDisasterRecoveryPlanDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsInt()
  @Min(0)
  rpoHours!: number;

  @IsInt()
  @Min(0)
  rtoHours!: number;

  @IsOptional()
  @IsString()
  @Length(0, 4000)
  runbookNotes?: string;
}
