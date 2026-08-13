import { IsString, Length } from "class-validator";

export class CreateTalentPoolTagDto {
  @IsString()
  @Length(1, 60)
  tag!: string;
}
