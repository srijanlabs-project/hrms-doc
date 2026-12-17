import { IsIn, IsOptional, IsString, IsUUID, Length } from "class-validator";

export const ASSET_CATEGORIES = ["Laptop", "Phone", "Monitor", "SimCard", "IdCard", "Peripheral", "PPE", "Other"] as const;

export class CreateAssetRequestDto {
  @IsIn(["Request", "Return"])
  kind!: "Request" | "Return";

  @IsIn(ASSET_CATEGORIES as unknown as string[])
  category!: string;

  @IsString()
  @Length(3, 300)
  description!: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  justification?: string;

  /** Return only: the assignment being handed back. */
  @IsOptional()
  @IsUUID()
  assignmentId?: string;
}

export class DecideAssetRequestDto {
  @IsOptional()
  @IsString()
  @Length(1, 500)
  note?: string;
}
