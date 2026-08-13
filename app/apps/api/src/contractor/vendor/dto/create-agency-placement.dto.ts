import { IsDateString, IsNumber, IsUUID, Min } from "class-validator";

export class CreateAgencyPlacementDto {
  @IsUUID()
  vendorId!: string;

  @IsUUID()
  externalWorkerId!: string;

  @IsNumber()
  @Min(0)
  placementFee!: number;

  @IsDateString()
  placementDate!: string;
}
