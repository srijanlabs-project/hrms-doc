import { IsBoolean, IsOptional, IsString, Length } from "class-validator";

export class CreateLocaleDto {
  @IsString()
  @Length(2, 10)
  code!: string;

  @IsString()
  @Length(1, 60)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
