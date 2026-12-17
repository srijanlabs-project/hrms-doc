import { IsString, Length } from "class-validator";

/** `key` is deliberately not editable: other configuration may reference the set by key. */
export class UpdateMasterDataSetDto {
  @IsString()
  @Length(1, 120)
  label!: string;
}
