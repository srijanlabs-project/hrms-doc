import { IsPositive, IsUUID, Max } from "class-validator";

export class ProposeItemDto {
  @IsUUID()
  employeeId!: string;

  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  proposedMonthlyBasic!: number;
}
