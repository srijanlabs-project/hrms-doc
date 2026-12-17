import { IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min, Max } from "class-validator";

const LICENSE_TYPES = ["ShopsAndEstablishment", "Factory", "CountrySpecific"];

export class CreateStatutoryLicenseDto {
  @IsIn(LICENSE_TYPES)
  licenseType!: string;

  @IsString()
  @IsNotEmpty()
  registrationNumber!: string;

  @IsString()
  @IsNotEmpty()
  issuingAuthority!: string;

  @IsOptional()
  @IsString()
  jurisdiction?: string;

  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validUntil!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650) // bound: days
  renewalReminderDays?: number;
}
