import { IsNumber, IsUUID, Min } from "class-validator";

export class CreateReferralPayoutDto {
  @IsUUID()
  candidateId!: string;

  @IsNumber()
  @Min(1)
  bonusAmount!: number;
}
