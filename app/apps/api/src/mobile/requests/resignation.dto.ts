import { IsDateString, IsOptional, IsString, Length } from "class-validator";

export class SubmitResignationDto {
  @IsString()
  @Length(5, 1000)
  reason!: string;

  /** Proposed last working day (YYYY-MM-DD). */
  @IsDateString()
  proposedLastDay!: string;
}

export class DecideResignationDto {
  @IsOptional()
  @IsString()
  @Length(1, 500)
  note?: string;

  /** Approver may agree a different last day than proposed. */
  @IsOptional()
  @IsDateString()
  approvedLastDay?: string;
}
