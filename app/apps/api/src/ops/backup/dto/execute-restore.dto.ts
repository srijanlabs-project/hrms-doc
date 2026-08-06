import { IsNotEmpty, IsString, Length } from "class-validator";

export class ExecuteRestoreDto {
  @IsString()
  @IsNotEmpty()
  @Length(10, 500)
  reason!: string;
}
