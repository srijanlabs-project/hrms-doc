import { IsString, Length } from "class-validator";

export class CreateMasterDataSetDto {
  @IsString()
  @Length(1, 60)
  key!: string;

  @IsString()
  @Length(1, 120)
  label!: string;
}
