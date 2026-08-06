import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from "class-validator";

export class CreateInsuranceClaimDto {
  @IsUUID()
  policyId!: string;

  @IsNumber()
  @Min(0)
  claimAmount!: number;

  @IsDateString()
  incidentDate!: string;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  description?: string;

  /** "TPA integration/reference data" catalog gap closure — routes the claim to a TPA. Optional, unchanged behavior when omitted. */
  @IsOptional()
  @IsUUID()
  tpaId?: string;
}
