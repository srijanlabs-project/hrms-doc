import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";

const PPE_TYPES = ["Helmet", "SafetyGoggles", "Gloves", "SafetyShoes", "HighVisVest", "RespiratoryMask", "Other"] as const;

export class CreatePpeIssuanceDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(PPE_TYPES)
  ppeType!: (typeof PPE_TYPES)[number];

  @IsDateString()
  issuedAt!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}
