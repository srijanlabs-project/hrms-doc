import { IsIn, IsInt, IsPositive, Max } from "class-validator";
import { PRIORITIES, QUEUES } from "../../ticket/dto/create-ticket.dto";

export class CreateSlaPolicyDto {
  @IsIn(QUEUES)
  queue!: (typeof QUEUES)[number];

  @IsIn(PRIORITIES)
  priority!: (typeof PRIORITIES)[number];

  @IsInt()
  @IsPositive()
  @Max(100_000) // bound: hours
  resolutionHours!: number;
}
