import { IsInt, IsOptional, IsPositive, IsString, Length, Max } from "class-validator";

export class CreateRewardItemDto {
  @IsString() @Length(2, 160) name!: string;
  @IsOptional() @IsString() @Length(0, 500) description?: string;
  @IsInt() @IsPositive() @Max(100_000_000) pointsCost!: number;
}
