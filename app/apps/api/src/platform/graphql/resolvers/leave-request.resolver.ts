import { Query, Resolver } from "@nestjs/graphql";
import { LeaveRequestService } from "../../../leave/request/leave-request.service";
import { LeaveRequestType } from "../types/leave-request.type";

/**
 * Read-only — calls the SAME LeaveRequestService.listMine() REST already
 * uses (the currently authenticated caller's own leave requests). No
 * mutations.
 */
@Resolver(() => LeaveRequestType)
export class LeaveRequestResolver {
  constructor(private readonly leaveRequestService: LeaveRequestService) {}

  @Query(() => [LeaveRequestType])
  async myLeaveRequests(): Promise<LeaveRequestType[]> {
    return this.leaveRequestService.listMine();
  }
}
