import { IsInt, IsOptional, IsString, Length, Min, Max } from "class-validator";

export class CreateMasterDataOptionDto {
  @IsString()
  @Length(1, 120)
  value!: string;

  @IsString()
  @Length(1, 120)
  label!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000) // bound: ordering index
  sortOrder?: number;
}
