import { IsOptional, IsPositive, IsString, Length, Max } from "class-validator";

export class DecideTravelAdvanceDto {
  @IsOptional() @IsPositive() @Max(1_000_000_000) approvedAmount?: number;
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}
