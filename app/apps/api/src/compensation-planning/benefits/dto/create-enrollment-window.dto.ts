import { IsDateString, IsString, Length } from "class-validator";

export class CreateEnrollmentWindowDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsDateString()
  opensAt!: string;

  @IsDateString()
  closesAt!: string;
}
