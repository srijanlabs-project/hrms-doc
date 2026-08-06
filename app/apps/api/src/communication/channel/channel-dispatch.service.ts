import { Inject, Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { ChannelMessageLogRepository } from "./channel-message-log.repository";
import {
  CHANNEL_DISPATCH_PROVIDER,
  type ChannelDispatchProvider,
} from "./channel-dispatch-provider.interface";
import type { SendChannelMessageDto } from "./dto/send-channel-message.dto";

/**
 * "Multi-channel notification abstraction" catalog gap closure — a single
 * send() entrypoint any module can call regardless of which of the four
 * channels the caller wants, with every attempt logged for audit/debugging.
 */
@Injectable()
export class ChannelDispatchService {
  constructor(
    @Inject(CHANNEL_DISPATCH_PROVIDER) private readonly provider: ChannelDispatchProvider,
    private readonly logRepository: ChannelMessageLogRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async send(dto: SendChannelMessageDto) {
    const { tenantId } = this.requireAuthenticated();
    const result = await this.provider.send(dto);
    return this.logRepository.create(tenantId, {
      channel: dto.channel,
      recipient: dto.recipient,
      subject: dto.subject,
      body: dto.body,
      status: result.success ? "Sent" : "Failed",
      errorMessage: result.errorMessage,
    });
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.logRepository.findAll(tenantId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
