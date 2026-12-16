import { IsEmail, IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

export class VerifyOtpDto {
  @IsString()
  @Matches(/^[a-z0-9-]{2,40}$/, { message: "tenantCode must be a lowercase slug" })
  tenantCode!: string;

  @IsEmail()
  @Length(3, 254)
  email!: string;

  @IsString()
  @Length(4, 10)
  otp!: string;

  /** "mobile" gets a bearer token in the response body (no cookie) and a 30-day sliding session. Defaults to "web". */
  @IsOptional()
  @IsIn(["web", "mobile"])
  client?: "web" | "mobile";

  @IsOptional()
  @IsString()
  @Length(1, 120)
  deviceLabel?: string;
}
