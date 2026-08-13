import { IsString, IsUUID, Length } from "class-validator";

export class UpsertTranslationStringDto {
  @IsUUID()
  localeId!: string;

  @IsString()
  @Length(1, 120)
  namespace!: string;

  @IsString()
  @Length(1, 120)
  key!: string;

  @IsString()
  @Length(0, 4000)
  value!: string;
}
