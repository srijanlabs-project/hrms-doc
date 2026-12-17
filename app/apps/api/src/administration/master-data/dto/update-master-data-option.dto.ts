import { IsInt, IsOptional, IsString, Length, Min, Max } from "class-validator";

/** `value` is deliberately not editable: it is the stable stored code; change the label instead. */
export class UpdateMasterDataOptionDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000) // bound: ordering index
  sortOrder?: number;
}
