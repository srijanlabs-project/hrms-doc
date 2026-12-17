import { IsDateString, IsNumber, IsPositive, IsUUID, Max } from "class-validator";

export class CreateOfferDto {
  @IsUUID()
  applicationId!: string;

  @IsNumber()
  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  monthlyBasic!: number;

  @IsDateString()
  joiningDate!: string;
}
