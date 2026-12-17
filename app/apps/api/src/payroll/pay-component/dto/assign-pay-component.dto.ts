import { IsNumber, IsOptional, IsUUID, Max, Min } from "class-validator";

export class AssignPayComponentDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  payComponentId!: string;

  /** Overrides the component's defaultValue when set. */
  @IsOptional()
  @IsNumber()
  @Min(-1_000_000_000) @Max(1_000_000_000) // bound: INR 100 crore sanity ceiling
  value?: number;
}
