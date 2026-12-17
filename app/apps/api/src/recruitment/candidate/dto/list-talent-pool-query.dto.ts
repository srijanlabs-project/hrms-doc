import { IsOptional, IsString, Length } from "class-validator";

export class ListTalentPoolQueryDto {
  @IsOptional()
  @IsString()
  @Length(1, 60)
  tag?: string;
}
