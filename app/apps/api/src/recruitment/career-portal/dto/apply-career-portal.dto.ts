import { Transform } from "class-transformer";
import { IsEmail, IsString, IsUUID, Length, Matches } from "class-validator";

export class ApplyCareerPortalDto {
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: "tenantCode must be a lowercase slug" })
  tenantCode!: string;

  @IsUUID()
  requisitionId!: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @Length(2, 120)
  fullName!: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  @IsEmail()
  @Length(3, 254)
  email!: string;
}
