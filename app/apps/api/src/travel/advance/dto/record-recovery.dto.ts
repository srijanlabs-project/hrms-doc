import { IsPositive } from "class-validator";

export class RecordRecoveryDto {
  @IsPositive()
  amount!: number;
}
