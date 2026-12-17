import { IsDateString, IsOptional } from "class-validator";

export class UpdateContractorContractDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
