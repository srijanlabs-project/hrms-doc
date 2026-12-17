import { IsBoolean, IsDateString, IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from "class-validator";

export class PunchDto {
  /** Omit (or "Auto") to toggle from the last punch today. */
  @IsOptional()
  @IsIn(["In", "Out", "Auto"])
  direction?: "In" | "Out" | "Auto";

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000)
  accuracyMeters?: number;

  /** Android Location.isMock() — set by the app; the server can only act on what it's told. */
  @IsOptional()
  @IsBoolean()
  mockLocation?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  installId?: string;

  /** Human device label (e.g. "samsung SM-A546E") — informational, stored with the punch. */
  @IsOptional()
  @IsString()
  @Length(1, 80)
  deviceModel?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  osVersion?: string;

  /** Wi-Fi corroboration: BSSID of the access point the phone was connected to. Recorded, never enforced. */
  @IsOptional()
  @Matches(/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/, { message: "wifiBssid must look like aa:bb:cc:dd:ee:ff." })
  wifiBssid?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64)
  wifiSsid?: string;

  /** StoredFile id of a selfie uploaded through POST /files (policy attendance.selfie.required). */
  @IsOptional()
  @IsUUID()
  selfieFileId?: string;

  /**
   * Offline punches: when the phone captured the punch. The server accepts it only within its backdate window
   * (24 h), flags it "OFFLINE", and still applies every other rule itself.
   */
  @IsOptional()
  @IsDateString()
  capturedAt?: string;
}
