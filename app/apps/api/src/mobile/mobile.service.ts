import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../auth/auth.repository";
import { MobilePunchService } from "../attendance/punch/mobile-punch.service";
import { ExpenseClaimRepository } from "../expense/expense-claim.repository";
import { LeaveRequestRepository } from "../leave/request/leave-request.repository";
import { CurrentEmployeeService } from "../people/current-employee.service";
import { EmployeeRepository } from "../people/employee/employee.repository";
import { RequestContextService } from "../platform/context/request-context.service";
import { AuthenticationAppError } from "../platform/errors/errors";
import { TravelRequestRepository } from "../travel/travel-request.repository";
import type { RegisterDeviceDto } from "./dto/register-device.dto";
import { MobileRepository } from "./mobile.repository";

const HR_ROLES = ["org_admin", "hr_ops"];

/**
 * Backend-for-the-app. One role-adaptive app serves everyone, so the server
 * tells it what the signed-in person can do (`capabilities`) rather than the
 * app guessing from role names — adding a role or a manager relationship
 * never needs an app release.
 *
 * Push without Google/FCM: the app calls `sync` on a schedule (every few
 * minutes while open, and from an OS background job otherwise) and raises
 * local notifications for anything new. Latency is the polling interval,
 * which is the accepted trade-off for owning the whole path.
 */
@Injectable()
export class MobileService {
  constructor(
    private readonly repository: MobileRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly authRepository: AuthRepository,
    private readonly employees: EmployeeRepository,
    private readonly punches: MobilePunchService,
    private readonly leaveRequests: LeaveRequestRepository,
    private readonly expenseClaims: ExpenseClaimRepository,
    private readonly travelRequests: TravelRequestRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async bootstrap() {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    const user = await this.authRepository.findUserById(tenantId, userId);
    if (!user) throw new AuthenticationAppError(this.requestContext.correlationId);

    const [reports, pendingApprovals, unread, attendance, minAppVersion] = await Promise.all([
      this.employees.findByManagerId(tenantId, employee.id),
      this.countPendingApprovals(tenantId, employee.id),
      this.repository.countUnread(tenantId, userId),
      this.punches.state(),
      this.repository.getMinAppVersion(tenantId),
    ]);

    const isHr = user.roles.some((r) => HR_ROLES.includes(r));
    return {
      serverTime: new Date().toISOString(),
      minAppVersion,
      user: { id: user.id, email: user.email, roles: user.roles },
      employee: {
        id: employee.id,
        code: employee.employeeCode,
        name: employee.legalName,
        department: employee.department?.name ?? null,
        status: employee.status,
      },
      capabilities: {
        isManager: reports.length > 0,
        isHr,
        canApprove: reports.length > 0 || isHr || pendingApprovals > 0,
        directReports: reports.length,
      },
      counts: { unreadNotifications: unread, pendingApprovals },
      attendance,
    };
  }

  async sync(sinceIso?: string, installId?: string) {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    // Default window if the app has never synced: the last day only (avoids a flood of old notifications on first run).
    const parsed = sinceIso ? new Date(sinceIso) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const since = Number.isNaN(parsed.getTime()) ? new Date(Date.now() - 24 * 60 * 60 * 1000) : parsed;

    if (installId) await this.repository.touchDevice(tenantId, userId, installId);
    const [notifications, unread, pendingApprovals] = await Promise.all([
      this.repository.findNotificationsSince(tenantId, userId, since),
      this.repository.countUnread(tenantId, userId),
      this.countPendingApprovals(tenantId, employee.id),
    ]);
    return {
      serverTime: new Date().toISOString(),
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        linkPath: n.linkPath,
        createdAt: n.createdAt,
        readAt: n.readAt,
      })),
      counts: { unreadNotifications: unread, pendingApprovals },
    };
  }

  async registerDevice(dto: RegisterDeviceDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    return this.repository.upsertDevice(tenantId, userId, dto);
  }

  async listMyDevices() {
    const { tenantId, userId } = this.requireAuthenticated();
    return this.repository.findDevicesForUser(tenantId, userId);
  }

  private async countPendingApprovals(tenantId: string, employeeId: string): Promise<number> {
    const [leave, expense, travel] = await Promise.all([
      this.leaveRequests.findForApprover(tenantId, employeeId, "Pending"),
      this.expenseClaims.findForApprover(tenantId, employeeId),
      this.travelRequests.findForApprover(tenantId, employeeId),
    ]);
    return leave.length + expense.filter((c) => c.status === "Pending").length + travel.filter((t) => t.status === "Pending").length;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) throw new AuthenticationAppError(this.requestContext.correlationId);
    return { tenantId, userId };
  }
}
