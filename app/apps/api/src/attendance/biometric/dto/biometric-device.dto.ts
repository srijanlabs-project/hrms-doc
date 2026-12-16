import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";
import { SUPPORTED_BIOMETRIC_VENDORS } from "../biometric-adapter.registry";

export class CreateBiometricDeviceDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsIn(SUPPORTED_BIOMETRIC_VENDORS)
  vendor!: (typeof SUPPORTED_BIOMETRIC_VENDORS)[number];

  @IsOptional()
  @IsString()
  @Length(1, 120)
  serialNumber?: string;

  /** The office this terminal is physically in. */
  @IsOptional()
  @IsUUID()
  geoFenceId?: string;

  @IsOptional()
  @IsIn(["In", "Out", "Auto"])
  defaultDirection?: "In" | "Out" | "Auto";
}

export class UpdateBiometricDeviceDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @IsOptional()
  @IsUUID()
  geoFenceId?: string;

  @IsOptional()
  @IsIn(["In", "Out", "Auto"])
  defaultDirection?: "In" | "Out" | "Auto";

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
