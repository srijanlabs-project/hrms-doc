import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsDateString, IsNumber, IsPositive, IsUUID, ValidateNested, Max } from "class-validator";

export class CtcComponentAmountDto {
  @IsUUID()
  componentDefinitionId!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  amount!: number;
}

export class SetCtcStructureDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  monthlyCtc!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CtcComponentAmountDto)
  components!: CtcComponentAmountDto[];

  @IsDateString()
  effectiveFrom!: string;
}
