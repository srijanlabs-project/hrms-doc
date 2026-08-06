import { ArrayMinSize, IsArray, IsUUID } from "class-validator";

export class AddClaimsToBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID(undefined, { each: true })
  claimIds!: string[];
}
