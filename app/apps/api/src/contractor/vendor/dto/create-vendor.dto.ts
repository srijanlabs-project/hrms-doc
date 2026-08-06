import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

const CATEGORIES = ["Vendor", "Agency"] as const;

export class CreateVendorDto {
  @IsString()
  @Length(1, 150)
  name!: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @Length(0, 30)
  contactPhone?: string;

  /** "Agency management as a distinct entity" catalog gap closure. Defaults to "Vendor" (unchanged behavior). */
  @IsOptional()
  @IsIn(CATEGORIES)
  category?: (typeof CATEGORIES)[number];

  /** Only meaningful when category is "Agency". */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionPercent?: number;
}
