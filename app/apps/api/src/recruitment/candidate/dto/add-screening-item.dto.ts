import { IsNotEmpty, IsString } from "class-validator";

export class AddScreeningItemDto {
  @IsString()
  @IsNotEmpty()
  label!: string;
}
