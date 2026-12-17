import { Injectable } from "@nestjs/common";
import { ForbiddenAppError as SodForbiddenError } from "../../platform/errors/errors";
import { violatesSegregationOfDuties } from "../../platform/security/segregation-of-duties";
import { AuthRepository } from "../../auth/auth.repository";
import { DelegationService } from "../../auth/delegation/delegation.service";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import type { CreateTimesheetEntryDto } from "./dto/create-timesheet-entry.dto";
import { TimesheetRepository } from "./timesheet.repository";

/** Hard sanity limits on logged time. */
export const MAX_ENTRY_HOURS = 16;
export const MAX_DAILY_HOURS = 24;

type Decision = "Approved" | "Rejected";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-TIMESHEET-001",
    code: "TIMESHEET-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-TIMESHEET-ENTRY",
    details: { currentState },
  });
}

/**
 * v1 slice of docs/08-submodule-specifications/07-workforce-management/05-timesheets.md.
 * No project/client/cost-center master data exists, so allocation is a
 * free-text activity label; no timesheet_header/period grouping, no dual
 * (manager + project-manager) approval, no billing/costing export. Approval
 * permission pattern mirrors LeaveRequestService (assigned manager, admin
 * override, or a TimesheetApproval/All delegate).
 */
@Injectable()
export class TimesheetService {
  constructor(
    private readonly repository: TimesheetRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
    private readonly delegationService: DelegationService,
  ) {}

  async create(dto: CreateTimesheetEntryDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const { approverEmployeeId } = await this.resolveApprover(tenantId, employee.managerId);

    if (dto.hours > MAX_ENTRY_HOURS) {
      throw new ValidationAppError([{ field: "hours", code: "EXCEEDS_MAX", message: `A single entry cannot exceed ${MAX_ENTRY_HOURS} hours.` }]);
    }
    const result = await this.repository.createWithinDailyCap(
      tenantId,
      {
        employeeId: employee.id,
        date: new Date(`${dto.date}T00:00:00.000Z`),
        hours: dto.hours,
        activity: dto.activity,
        status: "Submitted",
        approverId: approverEmployeeId,
      },
      MAX_DAILY_HOURS,
    );
    if (!result.ok) {
      throw new ValidationAppError([
        {
          field: "hours",
          code: "DAILY_CAP_EXCEEDED",
          message: `A day cannot total more than ${MAX_DAILY_HOURS} hours (${result.alreadyLogged} already logged for ${dto.date}).`,
        },
      ]);
    }
    return result.entry;
  }

  async listMine() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findForEmployee(tenantId, employee.id);
  }

  async listForApproval() {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    return this.repository.findForApprover(tenantId, employee.id);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listAll() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async decide(id: string, decision: Decision, note?: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const entry = await this.repository.findById(tenantId, id);
    if (!entry) {
      throw new NotFoundAppError("OBJ-TIMESHEET-ENTRY", "Timesheet entry not found.");
    }

    const user = await this.authRepository.findUserById(tenantId, userId);
    // Nobody approves their own request — not even HR. Runs before the admin override on purpose.
    if (violatesSegregationOfDuties(entry.employeeId, user?.employeeId)) {
      throw new SodForbiddenError(this.requestContext.correlationId);
    }
    const isAssignedApprover = !!user?.employeeId && user.employeeId === entry.approverId;
    const isAdminOverride = !!user?.roles.some((role) => role === "org_admin" || role === "hr_ops");
    let isDelegatedApprover = false;
    if (!isAssignedApprover && !isAdminOverride && entry.approverId) {
      const approverUser = await this.authRepository.findUserByEmployeeId(tenantId, entry.approverId);
      isDelegatedApprover =
        !!approverUser && (await this.delegationService.isDelegated(tenantId, userId, approverUser.id, "TimesheetApproval"));
    }
    if (!isAssignedApprover && !isAdminOverride && !isDelegatedApprover) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (entry.status !== "Submitted") {
      throw stateConflict(`This entry is already ${entry.status.toLowerCase()}.`, entry.status);
    }

    const won = await this.repository.decide(tenantId, id, { status: decision, decisionNote: note, decidedByUserId: userId });
    if (won !== 1) {
      throw stateConflict("This entry was already decided or withdrawn.", "Decided");
    }
    return this.repository.findById(tenantId, id);
  }

  async withdraw(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const count = await this.repository.cancel(tenantId, id, employee.id);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-TIMESHEET-ENTRY", "Entry not found, not yours, or no longer submitted.");
    }
  }

  /** A withdrawn entry sits in Draft; this sends it back for approval without re-keying it. */
  async resubmit(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const { approverEmployeeId } = await this.resolveApprover(tenantId, employee.managerId);
    const count = await this.repository.resubmit(tenantId, id, employee.id, approverEmployeeId);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-TIMESHEET-ENTRY", "Entry not found, not yours, or not a draft.");
    }
    return this.repository.findById(tenantId, id);
  }

  private async resolveApprover(tenantId: string, managerId: string | null) {
    if (!managerId) return { approverEmployeeId: undefined };
    const manager = await this.employeeRepository.findById(tenantId, managerId);
    return { approverEmployeeId: manager?.id };
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
