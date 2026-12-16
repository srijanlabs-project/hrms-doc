import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsLatitude, IsLongitude, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from "class-validator";

export class CreateGeoFenceDto {
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsLatitude()
  latitude!: number;

  @IsLongitude()
  longitude!: number;

  /** 20 m (a small office) to 5 km (a campus/plant). */
  @IsInt()
  @Min(20)
  @Max(5000)
  radiusMeters!: number;
}

export class UpdateGeoFenceDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(5000)
  radiusMeters?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SetAssignmentsDto {
  /** Empty array = unrestricted (the employee may punch at any active fence). */
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID("all", { each: true })
  employeeIds!: string[];
}

export class SetGeofenceModeDto {
  @IsIn(["Enforce", "Warn", "Off"])
  mode!: "Enforce" | "Warn" | "Off";
}

export class AddExemptionDto {
  @IsUUID()
  employeeId!: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  reason?: string;
}
