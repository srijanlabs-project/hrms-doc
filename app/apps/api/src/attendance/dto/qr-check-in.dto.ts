import { PunchDto } from "../punch/dto/punch.dto";
import { IsString, Length } from "class-validator";

/** A kiosk/site QR scan: the QR token plus the same optional location/device context as a phone punch. */
export class QrCheckInDto extends PunchDto {
  @IsString()
  @Length(8, 200)
  token!: string;
}
