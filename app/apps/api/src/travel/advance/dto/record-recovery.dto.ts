import { IsPositive, Max } from "class-validator";

export class RecordRecoveryDto {
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  amount!: number;
}
