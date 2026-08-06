import { IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Length, Max, Min } from "class-validator";

export class CreateRequisitionDto {
  @IsString()
  @Length(2, 20)
  code!: string;

  @IsString()
  @Length(2, 120)
  title!: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  hiringManagerId?: string;

  @IsInt()
  @Min(1)
  headcount!: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  compensationMin?: number;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  compensationMax?: number;

  @IsOptional()
  @IsDateString()
  targetJoinDate?: string;

  /** Internal Mobility: visible on the internal jobs board once Published. */
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;

  /** "Online screening/assessment test engine" — null (default) skips the timed test gate entirely. */
  @IsOptional()
  @IsInt()
  @Min(1)
  assessmentTimeLimitMinutes?: number;

  /** "Score-based auto-filter and stage-gating" — percent 0-100. Null (default) = no gating. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  assessmentPassingScore?: number;
}
