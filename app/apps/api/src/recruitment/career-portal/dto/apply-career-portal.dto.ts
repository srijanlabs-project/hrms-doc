import { IsEmail, IsString, IsUUID, Length, Matches } from "class-validator";

export class ApplyCareerPortalDto {
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: "tenantCode must be a lowercase slug" })
  tenantCode!: string;

  @IsUUID()
  requisitionId!: string;

  @IsString()
  @Length(2, 120)
  fullName!: string;

  @IsEmail()
  @Length(3, 254)
  email!: string;
}
