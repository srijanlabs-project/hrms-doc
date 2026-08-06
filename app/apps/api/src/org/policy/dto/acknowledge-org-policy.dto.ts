import { IsNotEmpty, IsString } from "class-validator";

export class AcknowledgeOrgPolicyDto {
  @IsString()
  @IsNotEmpty()
  acknowledgedName!: string;
}
