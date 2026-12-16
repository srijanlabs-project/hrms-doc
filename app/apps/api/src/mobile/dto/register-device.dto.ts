import { IsIn, IsOptional, IsString, Length } from "class-validator";

export class RegisterDeviceDto {
  /** Random id the app generates on first launch and keeps in its own storage. */
  @IsString()
  @Length(8, 80)
  installId!: string;

  @IsIn(["android", "ios"])
  platform!: "android" | "ios";

  @IsOptional()
  @IsString()
  @Length(1, 120)
  deviceName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  osVersion?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  appVersion?: string;
}
