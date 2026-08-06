import { IsIn, IsPositive } from "class-validator";

const VEHICLE_TYPES = ["Car", "Bike"] as const;

export class SetMileageRateDto {
  @IsIn(VEHICLE_TYPES)
  vehicleType!: (typeof VEHICLE_TYPES)[number];

  @IsPositive()
  ratePerKm!: number;
}
