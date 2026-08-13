import { Module } from "@nestjs/common";
import { LeaveRequestEventsListener } from "./leave-request-events.listener";

/**
 * "Event bus" catalog gap closure — @nestjs/event-emitter is registered
 * globally via EventEmitterModule.forRoot() in AppModule. This module holds
 * the listener side; LeaveRequestService (leave module) holds the one
 * demonstration emit. Every other cross-cutting call site in the codebase
 * (20+ services) still calls NotificationService/AuditService directly and
 * is completely unaffected — this is an additive parallel path, not a
 * replacement.
 */
@Module({
  providers: [LeaveRequestEventsListener],
})
export class EventsModule {}
