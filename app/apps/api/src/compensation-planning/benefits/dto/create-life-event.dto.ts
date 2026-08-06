import { IsDateString, IsIn } from "class-validator";

const EVENT_TYPES = ["Marriage", "Childbirth", "Adoption"] as const;

export class CreateLifeEventDto {
  @IsIn(EVENT_TYPES)
  eventType!: (typeof EVENT_TYPES)[number];

  @IsDateString()
  eventDate!: string;
}
