import { IsIn, IsOptional, IsString } from "class-validator";

export const REVEALABLE_TAX_FIELDS = ["panNumber", "uan", "pfAccountNumber", "pensionAccountNumber", "esicNumber"] as const;

export class RevealSensitiveFieldDto {
  @IsIn(["IdentityDocument", "BankAccount", "TaxProfile"])
  recordType!: "IdentityDocument" | "BankAccount" | "TaxProfile";

  @IsString()
  recordId!: string;

  /** Only for recordType "TaxProfile": which identifier to reveal (defaults to the PAN). */
  @IsOptional()
  @IsIn(REVEALABLE_TAX_FIELDS)
  field?: (typeof REVEALABLE_TAX_FIELDS)[number];
}
