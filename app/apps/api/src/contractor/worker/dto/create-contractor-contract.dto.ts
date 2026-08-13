import { IsDateString, IsUUID } from "class-validator";

export class CreateContractorContractDto {
  @IsUUID()
  externalWorkerId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}
