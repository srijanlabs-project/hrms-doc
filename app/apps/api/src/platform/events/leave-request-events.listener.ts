import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { AuditService } from "../audit/audit.service";

export interface LeaveRequestedEvent {
  tenantId: string;
  leaveRequestId: string;
  employeeId: string;
  employeeName: string;
  leaveType: string;
  days: number;
}

/**
 * "Event bus" catalog gap closure demonstration — the one subscriber wired
 * to LeaveRequestService's "leave.requested" emit (see its call site's
 * comment). Proves the bus works end-to-end (a real side effect — an audit
 * log entry — driven purely by the event, not a direct method call) without
 * requiring any other service in the app to migrate off direct
 * NotificationService/AuditService injection. See EventsModule's doc comment.
 */
@Injectable()
export class LeaveRequestEventsListener {
  constructor(private readonly audit: AuditService) {}

  @OnEvent("leave.requested")
  async handleLeaveRequested(event: LeaveRequestedEvent): Promise<void> {
    await this.audit.record({
      entityType: "LeaveRequest",
      entityId: event.leaveRequestId,
      action: "LeaveRequest.requested.event",
      after: { employeeId: event.employeeId, employeeName: event.employeeName, leaveType: event.leaveType, days: event.days },
    });
  }
}
