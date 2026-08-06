import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from "class-validator";

const PERQUISITE_TYPES = ["CompanyCar", "RentFreeAccommodation", "ESOP", "InterestFreeLoan", "Other"] as const;

export class CreatePerquisiteValuationDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  @Length(4, 10)
  financialYear!: string;

  @IsIn(PERQUISITE_TYPES)
  perquisiteType!: (typeof PERQUISITE_TYPES)[number];

  @IsNumber()
  @Min(0)
  valuationAmount!: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}
