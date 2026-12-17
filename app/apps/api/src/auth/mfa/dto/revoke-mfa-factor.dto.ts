import { IsString, Length, Matches } from "class-validator";

/** Revoking a factor needs a fresh code from that factor's authenticator app. */
export class RevokeMfaFactorDto {
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: "code must be 6 digits" })
  code!: string;
}
