import { IsIn, IsNumber, IsOptional, IsString, Length, Min, Max } from "class-validator";

const SLAB_TYPES = ["ProfessionalTax", "LabourWelfareFund", "MinimumWage"] as const;

export class UpsertStatutorySlabDto {
  /** An Indian state name (e.g. "Karnataka") or the literal "Default". */
  @IsString()
  @Length(1, 60)
  state!: string;

  @IsIn(SLAB_TYPES)
  type!: (typeof SLAB_TYPES)[number];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  threshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  employeeAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  employerAmount?: number;
}
