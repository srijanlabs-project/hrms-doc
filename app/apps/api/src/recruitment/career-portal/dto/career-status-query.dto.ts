import { Transform } from "class-transformer";
import { IsEmail, IsString, IsUUID, Length, Matches } from "class-validator";

const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toLowerCase() : value);

export class CareerStatusQueryDto {
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: "tenantCode must be a lowercase slug" })
  tenantCode!: string;

  @Transform(normalizeEmail)
  @IsEmail()
  @Length(3, 254)
  email!: string;

  @IsUUID()
  requisitionId!: string;
}
