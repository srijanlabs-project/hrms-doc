import { IsInt, IsISO8601, IsNotEmpty, IsOptional, IsPositive, IsString, Max } from "class-validator";

export class CreateLicenseDto {
  @IsNotEmpty() name!: string;
  @IsOptional() @IsString() vendor?: string;
  @IsInt() @IsPositive() @Max(1_000_000) totalSeats!: number;
  @IsOptional() @IsISO8601() expiryDate?: string;
}
