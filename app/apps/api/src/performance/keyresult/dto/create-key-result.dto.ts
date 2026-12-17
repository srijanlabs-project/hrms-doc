import { IsNumber, IsOptional, IsPositive, IsString, IsUUID, Length, Max } from "class-validator";

export class CreateKeyResultDto {
  @IsUUID()
  goalId!: string;

  @IsString()
  @Length(2, 160)
  title!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  targetValue!: number;

  @IsOptional()
  @IsString()
  @Length(0, 20)
  unit?: string;
}
