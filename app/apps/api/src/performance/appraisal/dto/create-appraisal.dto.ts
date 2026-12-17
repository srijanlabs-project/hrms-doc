import { IsInt, IsUUID, Min, Max } from "class-validator";

export class CreateAppraisalDto {
  @IsUUID()
  employeeId!: string;

  @IsInt()
  @Min(2000)
  @Max(2200) // bound: calendar year
  periodYear!: number;
}
