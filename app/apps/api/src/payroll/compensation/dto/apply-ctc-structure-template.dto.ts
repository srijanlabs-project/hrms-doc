import { IsDateString, IsNumber, IsPositive, IsUUID } from "class-validator";

export class ApplyCtcStructureTemplateDto {
  @IsUUID()
  employeeId!: string;

  @IsNumber()
  @IsPositive()
  monthlyCtc!: number;

  @IsDateString()
  effectiveFrom!: string;
}
