import { IsString, Length } from "class-validator";

export class PlaceLegalHoldDto {
  @IsString()
  @Length(2, 500)
  reason!: string;
}
