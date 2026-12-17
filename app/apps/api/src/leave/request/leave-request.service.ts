import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { ApprovalMatrixRunnerService } from "../../approval-matrix/approval-matrix-runner.service";
import { ApprovalInstanceRepository } from "../../approval-matrix/instance/approval-instance.repository";
import { ApprovalMatrixRuleRepository } from "../../approval-matrix/rule/approval-matrix-rule.repository";
import { AuthRepository } from "../../auth/auth.repository";
import { DelegationService } from "../../auth/delegation/delegation.service";
import { NotificationService } from "../../notifications/notification.service";
import { WorkCalendarRepository } from "../../org/work-calendar/work-calendar.repository";
import { CareerRepository } from "../../people/career/career.repository";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { PersonalDetailRepository } from "../../people/personal-detail/personal-detail.repository";
import { LocalizationService } from "../../platform/localization/localization.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { violatesSegregationOfDuties } from "../../platform/security/segregation-of-duties";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { WebhookDispatchService } from "../../webhook/webhook.service";
import { LeaveBalanceService } from "../balance/leave-balance.service";
import { LeavePolicyRepository, type EmployeeScope } from "../policy/leave-policy.repository";
import type { CreateLeaveRequestDto } from "./dto/create-leave-request.dto";
import { LeaveRequestRepository } from "./leave-request.repository";
import { checkProbationEligibility } from "./probation-eligibility-check";

type Decision = "Approved" | "Rejected";
const WORKFLOW_TYPE = "LeaveApproval";

@Injectable()
export class LeaveRequestService {
  constructor(
    private readonly repository: LeaveRequestRepository,
    private readonly balanceService: LeaveBalanceService,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly notificationService: NotificationService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
    private readonly delegationService: DelegationService,
    private readonly webhookDispatchService: WebhookDispatchService,
    private readonly policyRepository: LeavePolicyRepository,
    private readonly workCalendarRepository: WorkCalendarRepository,
    private readonly careerRepository: CareerRepository,
    private readonly personalDetailRepository: PersonalDetailRepository,
    private readonly approvalMatrixRunner: ApprovalMatrixRunnerService,
    private readonly approvalInstanceRepository: ApprovalInstanceRepository,
    private readonly approvalMatrixRuleRepository: ApprovalMatrixRuleRepository,
    private readonly eventEmitter: EventEmitter2,
    private readonly localization: LocalizationService,
  ) {}

  async create(dto: CreateLeaveRequestDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate < startDate) {
      throw new ValidationAppError([
        { field: "endDate", code: "BEFORE_START", message: "endDate must be on or after startDate." },
      ]);
    }
    if (dto.halfDayPortion && dto.startDate !== dto.endDate) {
      throw new ValidationAppError([
        { field: "halfDayPortion", code: "MULTI_DAY_HALF_DAY", message: "A half-day request must have the same start and end date." },
      ]);
    }
    const employeeScope: EmployeeScope = {
      gradeId: employee.gradeId,
      designationId: employee.designationId,
      departmentId: employee.departmentId,
    };
    let days = await this.computeLeaveDays(tenantId, employee.id, employeeScope, dto.leaveType, startDate, endDate);
    if (dto.halfDayPortion) {
      days = 0.5;
    }
    if (days === 0) {
      throw new ValidationAppError([
        { field: "endDate", code: "NO_WORKING_DAYS", message: "This date range has no working days to take as leave." },
      ]);
    }

    // "LWP conversion" catalog gap closure — a request exceeding the available
    // balance is no longer rejected outright; the excess is granted as unpaid
    // leave (lwpDays) instead. See LeaveRequest.lwpDays's schema comment for
    // the one real limitation: this doesn't yet feed payroll's payable-days
    // calculation, only AttendanceDay does today.
    const available = await this.balanceService.getAvailable(tenantId, employee, dto.leaveType);
    const lwpDays = Math.max(0, days - available);

    const activeProbation = await this.careerRepository.findActiveProbation(tenantId, employee.id);
    const warning = checkProbationEligibility(dto.leaveType, !!activeProbation);

    // Tenants with no configured Approval Matrix rule (every tenant today) fall straight
    // through to the original single-hop resolveApprover() — zero behavior change.
    const matchedRule = await this.approvalMatrixRunner.findEffectiveRule(tenantId, WORKFLOW_TYPE, employeeScope);

    if (!matchedRule) {
      const { approverEmployeeId, approverUserId } = await this.resolveApprover(tenantId, employee.managerId);
      if (!approverEmployeeId) {
        throw new ValidationAppError([
          {
            field: "leaveType",
            code: "NO_APPROVER",
            message: "You do not have a manager configured to approve leave requests.",
          },
        ]);
      }

      const request = await this.createOrConflict(tenantId, {
        employeeId: employee.id,
        leaveType: dto.leaveType,
        startDate,
        endDate,
        days,
        halfDayPortion: dto.halfDayPortion,
        lwpDays,
        reason: dto.reason,
        approverId: approverEmployeeId,
      });

      if (approverUserId) {
        // "Localization engine" catalog gap closure demonstration — falls
        // back to the literal English title below unless this tenant has
        // configured a second Locale and overridden this key, so behavior
        // is byte-identical for every tenant today.
        const title =
          (await this.localization.translate(tenantId, "leave.notification", "request-submitted-title")) ??
          "New leave request";
        await this.notificationService.notify(tenantId, approverUserId, {
          type: "leave.request.submitted",
          title,
          body: `${employee.legalName} requested ${days} day(s) of ${dto.leaveType} leave.`,
          linkPath: "/approvals",
        });
      }

      // "Event bus" catalog gap closure demonstration — emitted ALONGSIDE the
      // direct notificationService.notify() call above, not instead of it.
      // See platform/events/leave-request-events.listener.ts for the one
      // subscriber wired to this event; every other cross-cutting call site
      // in this codebase (20+ services) still calls
      // NotificationService/AuditService directly and is completely
      // unaffected by this — see EventsModule's doc comment for why.
      this.eventEmitter.emit("leave.requested", {
        tenantId,
        leaveRequestId: request.id,
        employeeId: employee.id,
        employeeName: employee.legalName,
        leaveType: dto.leaveType,
        days,
      });

      return { ...request, warning };
    }

    // Matrix-driven: create the request first (approverId starts null), then resolve the
    // chain's first step against it as the ApprovalInstance's polymorphic sourceId.
    const request = await this.createOrConflict(tenantId, {
      employeeId: employee.id,
      leaveType: dto.leaveType,
      startDate,
      endDate,
      days,
      halfDayPortion: dto.halfDayPortion,
      lwpDays,
      reason: dto.reason,
      approverId: null,
    });

    const runnerEmployee = { id: employee.id, managerId: employee.managerId, gradeId: employee.gradeId, designationId: employee.designationId };
    const result = await this.approvalMatrixRunner.startInstance(tenantId, WORKFLOW_TYPE, request.id, matchedRule, runnerEmployee);

    if (result.finalStatus === "Approved") {
      // Every step in the matched rule resolved to Skipped — no possible approver.
      // Don't leave the requester stuck pending forever.
      await this.repository.finalizeAuto(tenantId, request.id, "Approved");
      return { ...request, status: "Approved" as const, warning };
    }

    const currentStep = result.currentStep!;
    await this.repository.updateApprover(tenantId, request.id, currentStep.approverEmployeeId);

    if (currentStep.approverUserId) {
      await this.notificationService.notify(tenantId, currentStep.approverUserId, {
        type: "leave.request.submitted",
        title: "New leave request",
        body: `${employee.legalName} requested ${days} day(s) of ${dto.leaveType} leave.`,
        linkPath: "/approvals",
      });
    } else if (currentStep.roleName) {
      const roleUsers = await this.authRepository.findUsersWithAnyRole(tenantId, [currentStep.roleName]);
      await Promise.all(
        roleUsers.map((u) =>
          this.notificationService.notify(tenantId, u.id, {
            type: "leave.request.submitted",
            title: "New leave request",
            body: `${employee.legalName} requested ${days} day(s) of ${dto.leaveType} leave.`,
            linkPath: "/approvals",
          }),
        ),
      );
    }

    return { ...request, approverId: currentStep.approverEmployeeId, warning };
  }

  /** 409 when the employee already has a Pending/Approved request overlapping these dates. */
  private async createOrConflict(tenantId: string, data: Parameters<LeaveRequestRepository["createUnlessOverlapping"]>[1]) {
    const created = await this.repository.createUnlessOverlapping(tenantId, data);
    if (!created) {
      throw new AppError({
        errorRef: "ERR-LEAVE-003",
        code: "LEAVE-003",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: "You already have a pending or approved leave request overlapping these dates.",
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-LEAVE-REQUEST",
        details: { currentState: "Overlap" },
      });
    }
    return created;
  }

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findForEmployee(tenantId, employee.id);
  }

  async listForApproval(status?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findForApprover(tenantId, employee.id, status);
  }

  async decide(id: string, decision: Decision, note?: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const request = await this.repository.findById(tenantId, id);
    if (!request) {
      throw new NotFoundAppError("OBJ-LEAVE-REQUEST", "Leave request not found.");
    }

    const instance = await this.approvalInstanceRepository.findBySource(tenantId, WORKFLOW_TYPE, id);
    const currentStep = instance?.steps.find((s) => s.stepOrder === instance.currentStepOrder && s.status === "Pending");

    const user = await this.authRepository.findUserById(tenantId, userId);
    if (violatesSegregationOfDuties(request.employeeId, user?.employeeId)) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const isAssignedApprover = currentStep
      ? currentStep.stepType !== "Role" && !!user?.employeeId && user.employeeId === currentStep.approverEmployeeId
      : !!user?.employeeId && user.employeeId === request.approverId;
    const isRoleAuthorized = !!currentStep?.roleName && !!user?.roles.includes(currentStep.roleName);
    const isAdminOverride = !!user?.roles.some((role) => role === "org_admin" || role === "hr_ops");
    const assignedApproverId = currentStep ? currentStep.approverEmployeeId : request.approverId;
    let isDelegatedApprover = false;
    if (!isAssignedApprover && !isRoleAuthorized && !isAdminOverride && assignedApproverId) {
      const approverUser = await this.authRepository.findUserByEmployeeId(tenantId, assignedApproverId);
      isDelegatedApprover = !!approverUser && (await this.delegationService.isDelegated(tenantId, userId, approverUser.id, "LeaveApproval"));
    }
    if (!isAssignedApprover && !isRoleAuthorized && !isAdminOverride && !isDelegatedApprover) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (request.status !== "Pending") {
      throw new AppError({
        errorRef: "ERR-LEAVE-002",
        code: "LEAVE-002",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: `This request is already ${request.status.toLowerCase()}.`,
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-LEAVE-REQUEST",
        details: { currentState: request.status },
      });
    }

    let finalDecision: Decision = decision;
    if (instance && currentStep && decision === "Approved") {
      const rule = await this.approvalMatrixRuleRepository.findById(tenantId, instance.ruleId!);
      const requester = await this.employeeRepository.findById(tenantId, request.employeeId);
      const runnerEmployee = {
        id: request.employeeId,
        managerId: requester?.managerId ?? null,
        gradeId: requester?.gradeId ?? null,
        designationId: requester?.designationId ?? null,
      };
      const result = await this.approvalMatrixRunner.advanceStep(
        tenantId,
        instance.id,
        currentStep.id,
        currentStep.stepOrder,
        rule!,
        runnerEmployee,
        userId,
        note,
      );

      if (result.finalStatus === "Pending") {
        // More steps remain — stays Pending, just moves to the next approver.
        await this.repository.updateApprover(tenantId, id, result.currentStep!.approverEmployeeId);
        const nextStep = result.currentStep!;
        if (nextStep.approverUserId) {
          await this.notificationService.notify(tenantId, nextStep.approverUserId, {
            type: "leave.request.submitted",
            title: "Leave request awaiting your approval",
            body: `A ${request.leaveType} leave request (${request.days} day(s)) needs your approval.`,
            linkPath: "/approvals",
          });
        } else if (nextStep.roleName) {
          const roleUsers = await this.authRepository.findUsersWithAnyRole(tenantId, [nextStep.roleName]);
          await Promise.all(
            roleUsers.map((u) =>
              this.notificationService.notify(tenantId, u.id, {
                type: "leave.request.submitted",
                title: "Leave request awaiting your approval",
                body: `A ${request.leaveType} leave request (${request.days} day(s)) needs your approval.`,
                linkPath: "/approvals",
              }),
            ),
          );
        }
        return this.repository.findById(tenantId, id);
      }
      // finalStatus === "Approved" — last step decided, fall through to finalize below.
    } else if (instance && currentStep && decision === "Rejected") {
      // One rejection kills the whole chain.
      await this.approvalInstanceRepository.decideStep(tenantId, currentStep.id, { status: "Rejected", decidedByUserId: userId, decisionNote: note });
      await this.approvalInstanceRepository.finalizeInstance(tenantId, instance.id, "Rejected");
    }

    // Guarded Pending -> decided transition: only the winner of a concurrent decide/cancel runs side effects.
    const won = await this.repository.decide(tenantId, id, { status: finalDecision, decisionNote: note, decidedByUserId: userId });
    if (won !== 1) {
      throw new AppError({
        errorRef: "ERR-LEAVE-002",
        code: "LEAVE-002",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: "This request was already decided or cancelled.",
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-LEAVE-REQUEST",
        details: { currentState: "Decided" },
      });
    }

    const employeeUser = await this.authRepository.findUserByEmployeeId(tenantId, request.employeeId);
    if (employeeUser) {
      await this.notificationService.notify(tenantId, employeeUser.id, {
        type: `leave.request.${finalDecision.toLowerCase()}`,
        title: `Leave request ${finalDecision.toLowerCase()}`,
        body: `Your ${request.leaveType} leave request (${request.days} day(s)) was ${finalDecision.toLowerCase()}.`,
        linkPath: "/leave",
      });
    }

    await this.webhookDispatchService.dispatch(tenantId, `leave.request.${finalDecision.toLowerCase()}`, {
      requestId: id,
      employeeId: request.employeeId,
      leaveType: request.leaveType,
      days: request.days,
      status: finalDecision,
    });

    return this.repository.findById(tenantId, id);
  }

  /**
   * "Leave calendar" + "Team leave planning" catalog gap closure — a
   * manager-facing, team-wide view (every direct report, not just the
   * caller's own requests), plus overlap detection for planning purposes.
   * Defaults to the next 60 days when no range is given.
   */
  async getTeamCalendar(from?: string, to?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const roster = await this.employeeRepository.findByManagerId(tenantId, employee.id);
    if (roster.length === 0) {
      return { entries: [], overlaps: [] };
    }

    const rangeStart = from ? new Date(from) : new Date();
    const rangeEnd = to ? new Date(to) : new Date(rangeStart.getTime() + 60 * 24 * 60 * 60 * 1000);
    const entries = await this.repository.findApprovedForEmployeesInRange(
      tenantId,
      roster.map((e) => e.id),
      rangeStart,
      rangeEnd,
    );

    // Flag any pair of entries whose date ranges overlap — the actual
    // "planning" signal a manager needs (too many direct reports out at once).
    const overlaps: { firstEmployeeName: string; secondEmployeeName: string; overlapStart: Date; overlapEnd: Date }[] = [];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i];
        const b = entries[j];
        const overlapStart = a.startDate > b.startDate ? a.startDate : b.startDate;
        const overlapEnd = a.endDate < b.endDate ? a.endDate : b.endDate;
        if (overlapStart <= overlapEnd) {
          overlaps.push({
            firstEmployeeName: a.employee.legalName,
            secondEmployeeName: b.employee.legalName,
            overlapStart,
            overlapEnd,
          });
        }
      }
    }

    return {
      entries: entries.map((e) => ({
        id: e.id,
        employeeName: e.employee.legalName,
        leaveType: e.leaveType,
        startDate: e.startDate,
        endDate: e.endDate,
        days: e.days,
      })),
      overlaps,
    };
  }

  async cancel(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const count = await this.repository.cancel(tenantId, id, employee.id);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-LEAVE-REQUEST", "Request not found, not yours, or no longer pending.");
    }
  }

  /**
   * Wave 2 W2·E08 gap-closure (holiday integration + sandwich rule). Default:
   * charge only working days per the employee's effective WorkCalendar
   * (holidays/weekends inside the range aren't consumed). When the leave
   * type's policy has sandwichRuleEnabled, revert to the full inclusive
   * calendar-day count — a weekend/holiday sandwiched between two
   * leave-consuming days counts against the employee too. No calendar
   * assigned falls back to the original full inclusive count unchanged.
   */
  private async computeLeaveDays(
    tenantId: string,
    employeeId: string,
    employeeScope: EmployeeScope,
    leaveType: string,
    startDate: Date,
    endDate: Date,
  ): Promise<number> {
    const totalCalendarDays = Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;

    const policy = await this.policyRepository.findEffective(tenantId, leaveType, employeeScope);
    if (policy?.sandwichRuleEnabled) {
      return totalCalendarDays;
    }

    // "State-specific statutory holiday calendars" catalog gap closure —
    // Department-scope still wins over State-scope (see
    // WorkCalendarRepository.findEffectiveCalendarId), so this lookup only
    // changes behavior for employees whose department has no calendar
    // assignment of its own.
    const personalDetail = await this.personalDetailRepository.findByEmployeeId(tenantId, employeeId);
    const calendarId = await this.workCalendarRepository.findEffectiveCalendarId(
      tenantId,
      employeeScope.departmentId,
      personalDetail?.currentState,
    );
    if (!calendarId) {
      return totalCalendarDays;
    }

    const nonWorkingDates = await this.workCalendarRepository.findNonWorkingDatesInRange(tenantId, calendarId, startDate, endDate);
    let workingDays = 0;
    for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      if (!nonWorkingDates.has(d.toISOString().slice(0, 10))) {
        workingDays += 1;
      }
    }
    return workingDays;
  }

  private async resolveApprover(tenantId: string, managerId: string | null) {
    if (!managerId) return { approverEmployeeId: undefined, approverUserId: undefined };
    const manager = await this.employeeRepository.findById(tenantId, managerId);
    if (!manager) return { approverEmployeeId: undefined, approverUserId: undefined };
    const managerUser = await this.authRepository.findUserByEmployeeId(tenantId, manager.id);
    return { approverEmployeeId: manager.id, approverUserId: managerUser?.id };
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
