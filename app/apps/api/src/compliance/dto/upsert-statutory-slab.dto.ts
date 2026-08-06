import { IsIn, IsNumber, IsOptional, IsString, Length, Min } from "class-validator";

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
  threshold?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  employeeAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  employerAmount?: number;
}
