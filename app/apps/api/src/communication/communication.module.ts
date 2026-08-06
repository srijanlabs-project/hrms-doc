import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PeopleModule } from "../people/people.module";
import { AnnouncementController } from "./announcement/announcement.controller";
import { AnnouncementRepository } from "./announcement/announcement.repository";
import { AnnouncementService } from "./announcement/announcement.service";
import { ChannelDispatchController } from "./channel/channel-dispatch.controller";
import { ChannelDispatchService } from "./channel/channel-dispatch.service";
import { ChannelMessageLogRepository } from "./channel/channel-message-log.repository";
import { CHANNEL_DISPATCH_PROVIDER, ConsoleChannelDispatchProvider } from "./channel/channel-dispatch-provider.interface";
import { AnnouncementCommentController } from "./comment/announcement-comment.controller";
import { AnnouncementCommentRepository } from "./comment/announcement-comment.repository";
import { AnnouncementCommentService } from "./comment/announcement-comment.service";

/**
 * Communication Platform, Wave 4 W4·E23 —
 * docs/03-module-specifications/23-communication-platform.md. v1 slice:
 * Announcement, collapsing announcements/news/bulletin-board/campaigns into
 * one type-tagged entity with a Draft/Published/Archived lifecycle — a real
 * catalog-gap fill that replaces the hardcoded home-dashboard Announcements
 * widget. Deepened per Wave 3 E15 gap closure ("employee communications")
 * with employee comments on announcements — a real two-way engagement layer,
 * not a duplicate broadcast mechanism. Multi-channel dispatch
 * (Email/Sms/Push/WhatsApp) now has a real abstraction — one send()
 * entrypoint plus a delivery log — behind ConsoleChannelDispatchProvider;
 * swap in a real vendor SDK later (see channel-dispatch-provider.interface.ts).
 * Slack/Teams integration stays deferred — no real external gateway exists.
 */
@Module({
  imports: [AuthModule, PeopleModule],
  controllers: [AnnouncementController, AnnouncementCommentController, ChannelDispatchController],
  providers: [
    AnnouncementService,
    AnnouncementRepository,
    AnnouncementCommentService,
    AnnouncementCommentRepository,
    ChannelDispatchService,
    ChannelMessageLogRepository,
    { provide: CHANNEL_DISPATCH_PROVIDER, useClass: ConsoleChannelDispatchProvider },
  ],
  exports: [ChannelDispatchService],
})
export class CommunicationModule {}
