import { IsUUID } from "class-validator";

export class AddPanelistDto {
  @IsUUID()
  employeeId!: string;
}
