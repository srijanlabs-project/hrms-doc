import { IsOptional, IsString, Length } from "class-validator";

export class CreateFormDefinitionDto {
  @IsString()
  @Length(1, 60)
  entityType!: string;

  @IsString()
  @Length(1, 120)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;
}
