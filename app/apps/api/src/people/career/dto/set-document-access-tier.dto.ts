import { IsIn } from "class-validator";

const ACCESS_TIERS = ["Standard", "Restricted", "Confidential"] as const;

export class SetDocumentAccessTierDto {
  @IsIn(ACCESS_TIERS)
  accessTier!: (typeof ACCESS_TIERS)[number];
}
