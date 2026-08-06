import { Type } from "class-transformer";
import { ArrayMinSize, IsArray, IsDateString, IsNumber, IsPositive, IsUUID, ValidateNested } from "class-validator";

export class CtcComponentAmountDto {
  @IsUUID()
  componentDefinitionId!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;
}

export class SetCtcStructureDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  @IsPositive()
  monthlyCtc!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CtcComponentAmountDto)
  components!: CtcComponentAmountDto[];

  @IsDateString()
  effectiveFrom!: string;
}
