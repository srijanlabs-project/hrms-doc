import { IsString, Length } from "class-validator";

export class CreateReimbursementBatchDto {
  /** e.g. "2026-08". */
  @IsString()
  @Length(4, 20)
  periodLabel!: string;
}
