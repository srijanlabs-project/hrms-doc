import { IsNumber, IsUUID, Min, Max } from "class-validator";

export class CreateReferralPayoutDto {
  @IsUUID()
  candidateId!: string;

  @IsNumber()
  @Min(1)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  bonusAmount!: number;
}
