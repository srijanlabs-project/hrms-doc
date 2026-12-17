import { IsNumber, IsPositive, IsString, IsUUID, Length, Max } from "class-validator";

export class ProposePayoutItemDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  proposedAmount!: number;

  @IsString()
  @Length(1, 500)
  reason!: string;
}
