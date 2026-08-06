import { IsString, Length } from "class-validator";

export class AddAgendaItemDto {
  @IsString()
  @Length(1, 200)
  topic!: string;
}
