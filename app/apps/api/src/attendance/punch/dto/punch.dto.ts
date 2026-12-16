import { IsBoolean, IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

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
}
