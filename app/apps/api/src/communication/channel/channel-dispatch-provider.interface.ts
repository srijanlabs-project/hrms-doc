import { Injectable, Logger } from "@nestjs/common";

export interface ChannelMessage {
  channel: "Email" | "Sms" | "Push" | "WhatsApp";
  recipient: string;
  subject?: string;
  body: string;
}

export interface ChannelDispatchResult {
  success: boolean;
  errorMessage?: string;
}

/**
 * Delivery boundary for outbound notifications, same swap-in pattern as
 * auth/otp/otp-provider.ts. One interface covers all four channels — a real
 * implementation would route Email/Sms/Push/WhatsApp to distinct vendor
 * SDKs internally, but callers (ChannelDispatchService) never need to know.
 *
 * BEFORE UAT: replace ConsoleChannelDispatchProvider with a real integration
 * (SES/SNS, Twilio, FCM, WhatsApp Business API). Swap it in
 * CommunicationModule's providers array; nothing else needs to change.
 */
export interface ChannelDispatchProvider {
  send(message: ChannelMessage): Promise<ChannelDispatchResult>;
}

export const CHANNEL_DISPATCH_PROVIDER = Symbol("CHANNEL_DISPATCH_PROVIDER");

/** Dev-only: logs the message instead of delivering it, always succeeds. */
@Injectable()
export class ConsoleChannelDispatchProvider implements ChannelDispatchProvider {
  private readonly logger = new Logger("ConsoleChannelDispatchProvider");

  async send(message: ChannelMessage): Promise<ChannelDispatchResult> {
    this.logger.log(`[DEV ONLY, NOT FOR UAT] ${message.channel} -> ${message.recipient}: ${message.subject ?? ""} ${message.body}`);
    return { success: true };
  }
}
