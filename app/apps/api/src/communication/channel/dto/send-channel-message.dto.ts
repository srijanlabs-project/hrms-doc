import { IsIn, IsOptional, IsString, Length } from "class-validator";

const CHANNELS = ["Email", "Sms", "Push", "WhatsApp"] as const;

export class SendChannelMessageDto {
  @IsIn(CHANNELS)
  channel!: (typeof CHANNELS)[number];

  @IsString()
  @Length(1, 320)
  recipient!: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  subject?: string;

  @IsString()
  @Length(1, 4000)
  body!: string;
}
