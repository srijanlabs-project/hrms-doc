import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, Length, Max, Min } from "class-validator";

const RELATIONSHIPS = ["Spouse", "Child", "Parent", "Sibling", "Other"] as const;

export class CreateDependentDto {
  @IsString()
  @Length(1, 120)
  fullName!: string;

  @IsIn(RELATIONSHIPS)
  relationship!: (typeof RELATIONSHIPS)[number];

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsBoolean()
  isDependent?: boolean;

  @IsOptional()
  @IsBoolean()
  isNominee?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  nomineeSharePercent?: number;
}
