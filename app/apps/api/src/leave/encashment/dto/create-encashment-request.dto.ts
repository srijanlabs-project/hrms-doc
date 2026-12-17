import { IsNumber, IsOptional, IsString, Length, Min, Max } from "class-validator";

export class CreateEncashmentRequestDto {
  @IsString()
  @Length(1, 40)
  leaveType!: string;

  @IsNumber()
  @Min(0.5)
  @Max(366) // bound: days in a year
  days!: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  reason?: string;
}
