import { IsPositive, Max } from "class-validator";

export class CreateTravelAdvanceDto {
  @IsPositive() @Max(1_000_000_000) requestedAmount!: number;
}
