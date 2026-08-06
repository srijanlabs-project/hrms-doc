import { IsString, IsUUID, Length } from "class-validator";

export class CreateCorporateCardDto {
  @IsUUID()
  employeeId!: string;

  @IsString()
  @Length(4, 4)
  cardLastFour!: string;

  @IsString()
  @Length(2, 60)
  issuer!: string;
}
