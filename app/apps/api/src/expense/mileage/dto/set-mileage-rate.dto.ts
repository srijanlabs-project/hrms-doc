import { IsIn, IsPositive, Max } from "class-validator";

const VEHICLE_TYPES = ["Car", "Bike"] as const;

export class SetMileageRateDto {
  @IsIn(VEHICLE_TYPES)
  vehicleType!: (typeof VEHICLE_TYPES)[number];

  @IsPositive()
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  ratePerKm!: number;
}
