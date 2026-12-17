import { IsNumber, Min, Max } from "class-validator";

export class SetFlexBasketDto {
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  annualAmount!: number;
}
