import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ChannelDispatchService } from "./channel-dispatch.service";
import { SendChannelMessageDto } from "./dto/send-channel-message.dto";

/** HTTP only — no business logic. Admin-triggered sends + delivery log. */
@Roles("org_admin", "hr_ops")
@Controller("communications/channel-messages")
export class ChannelDispatchController {
  constructor(private readonly service: ChannelDispatchService) {}

  @Post()
  @HttpCode(201)
  async send(@Body() dto: SendChannelMessageDto) {
    return { data: await this.service.send(dto) };
  }

  @Get()
  async list() {
    return { data: await this.service.list() };
  }
}
