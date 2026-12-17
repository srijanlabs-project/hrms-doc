import { IsDateString, IsNumber, IsUUID, Min, Max } from "class-validator";

export class CreateAgencyPlacementDto {
  @IsUUID()
  vendorId!: string;

  @IsUUID()
  externalWorkerId!: string;

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  placementFee!: number;

  @IsDateString()
  placementDate!: string;
}
