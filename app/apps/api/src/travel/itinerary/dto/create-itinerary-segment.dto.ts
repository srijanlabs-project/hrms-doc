import { IsDateString, IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from "class-validator";

const MODES = ["Flight", "Train", "Bus", "Car", "Hotel", "Other"] as const;
const TRAVEL_CLASSES = ["Economy", "PremiumEconomy", "Business", "First"] as const;

export class CreateItinerarySegmentDto {
  @IsInt() @Min(1) @Max(100_000) sequence!: number;
  @IsIn(MODES) mode!: (typeof MODES)[number];
  @IsString() @Length(1, 120) fromLocation!: string;
  @IsString() @Length(1, 120) toLocation!: string;
  @IsDateString() departAt!: string;
  @IsOptional() @IsDateString() arriveAt?: string;
  @IsOptional() @IsString() @Length(0, 120) bookingReference?: string;
  @IsOptional() @IsString() @Length(0, 500) notes?: string;
  /** Only meaningful for Flight/Train modes — checked against the effective ExpensePolicy tier if one is configured. */
  @IsOptional() @IsIn(TRAVEL_CLASSES) travelClass?: (typeof TRAVEL_CLASSES)[number];
  /** Only meaningful for Hotel mode. */
  @IsOptional() @IsInt() @Min(1) @Max(7) hotelStarRating?: number;
}

export { MODES as ITINERARY_MODES, TRAVEL_CLASSES as ITINERARY_TRAVEL_CLASSES };
