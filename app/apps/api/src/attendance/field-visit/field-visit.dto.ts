import { IsBoolean, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

class LocationFields {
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

  @IsOptional()
  @IsBoolean()
  mockLocation?: boolean;
}

export class StartFieldVisitDto extends LocationFields {
  @IsString()
  @Length(2, 120)
  clientName!: string;

  @IsString()
  @Length(2, 200)
  place!: string;

  @IsOptional()
  @IsString()
  @Length(1, 1000)
  notes?: string;
}

export class EndFieldVisitDto extends LocationFields {
  @IsOptional()
  @IsString()
  @Length(1, 1000)
  notes?: string;
}
