import { IsIn, IsString, Length } from "class-validator";

export class RunAccrualDto {
  /** e.g. "2026-08" for Monthly, "2026" for Annual. */
  @IsString()
  @Length(4, 7)
  periodLabel!: string;

  @IsIn(["Monthly", "Annual"])
  frequency!: "Monthly" | "Annual";
}
