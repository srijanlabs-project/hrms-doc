import { Injectable } from "@nestjs/common";
import { ApprovalMatrixRunnerService } from "../approval-matrix/approval-matrix-runner.service";
import { ApprovalInstanceRepository } from "../approval-matrix/instance/approval-instance.repository";
import { ApprovalMatrixRuleRepository } from "../approval-matrix/rule/approval-matrix-rule.repository";
import { AuthRepository } from "../auth/auth.repository";
import { DelegationService } from "../auth/delegation/delegation.service";
import { NotificationService } from "../notifications/notification.service";
import { DepartmentBudgetRepository } from "../mss/budget/department-budget.repository";
import { CurrentEmployeeService } from "../people/current-employee.service";
import { EmployeeRepository } from "../people/employee/employee.repository";
import { RequestContextService } from "../platform/context/request-context.service";
import { AppError } from "../platform/errors/app-error";
import {
  AuthenticationAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from "../platform/errors/errors";
import { validateClaimBounds } from "./expense-claim-validation";
import { violatesSegregationOfDuties } from "../platform/security/segregation-of-duties";
import { assertFileUploadedByCaller } from "../common/files/file-ownership";
import { PrismaService } from "../platform/prisma/prisma.service";
import { WebhookDispatchService } from "../webhook/webhook.service";
import { ExpenseClaimRepository } from "./expense-claim.repository";
import type { CreateExpenseClaimDto } from "./dto/create-expense-claim.dto";
import { checkCategoryCap } from "./expense-policy/expense-policy-check";
import { ExpensePolicyRepository } from "./expense-policy/expense-policy.repository";
import { MileageRateRepository } from "./mileage/mileage-rate.repository";

type Decision = "Approved" | "Rejected";
const WORKFLOW_TYPE = "ExpenseApproval";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-EXPENSE-001",
    code: "EXPENSE-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-EXPENSE-CLAIM",
    details: { currentState },
  });
}

/**
 * v1 slice — see schema.prisma's ExpenseClaim comment for the full list of
 * collapsed spec features. Approval permission pattern mirrors
 * LeaveRequestService exactly (assigned manager or org_admin/hr_ops override).
 */
@Injectable()
export class ExpenseClaimService {
  constructor(
    private readonly repository: ExpenseClaimRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly authRepository: AuthRepository,
    private readonly notificationService: NotificationService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
    private readonly delegationService: DelegationService,
    private readonly webhookDispatchService: WebhookDispatchService,
    private readonly approvalMatrixRunner: ApprovalMatrixRunnerService,
    private readonly approvalInstanceRepository: ApprovalInstanceRepository,
    private readonly approvalMatrixRuleRepository: ApprovalMatrixRuleRepository,
    private readonly expensePolicyRepository: ExpensePolicyRepository,
    private readonly mileageRateRepository: MileageRateRepository,
    private readonly departmentBudgetRepository: DepartmentBudgetRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateExpenseClaimDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();

    const { userId } = this.requireAuthenticated();
    const expenseDate = new Date(dto.expenseDate);

    const boundErrors = validateClaimBounds({ amount: dto.amount, gstAmount: dto.gstAmount, expenseDate });
    if (boundErrors.length > 0) {
      throw new ValidationAppError(boundErrors);
    }

    // "Mileage/fuel rules" catalog gap closure — self-driven vehicle claims
    // compute `amount` server-side from an active MileageRate. A Mileage claim with no distance/vehicle or
    // no configured rate is rejected: the client-supplied amount must never be trusted for it.
    let amount = dto.amount;
    if (dto.category === "Mileage") {
      if (!dto.distanceKm || !dto.vehicleType) {
        throw new ValidationAppError([
          { field: "distanceKm", code: "MILEAGE_DETAILS_REQUIRED", message: "A Mileage claim requires distanceKm and vehicleType." },
        ]);
      }
      const rate = await this.mileageRateRepository.findActiveForVehicleType(tenantId, dto.vehicleType);
      if (!rate) {
        throw new ValidationAppError([
          { field: "vehicleType", code: "NO_MILEAGE_RATE", message: `No active mileage rate is configured for ${dto.vehicleType}.` },
        ]);
      }
      amount = Math.round(dto.distanceKm * rate.ratePerKm * 100) / 100;
      if (dto.gstAmount !== undefined && dto.gstAmount > amount) {
        throw new ValidationAppError([{ field: "gstAmount", code: "OUT_OF_RANGE", message: "gstAmount must be between 0 and the claim amount." }]);
      }
    }

    // Receipt must be the caller's own upload and not already used by another live claim.
    if (dto.receiptFileId) {
      await assertFileUploadedByCaller(this.prisma, { tenantId, userId, fileId: dto.receiptFileId, field: "receiptFileId" });
      if (await this.repository.findByReceiptFile(tenantId, dto.receiptFileId)) {
        throw stateConflict("This receipt is already attached to another expense claim.", "ReceiptInUse");
      }
    }

    // A linked trip must be the caller's own and already approved (or completed).
    if (dto.travelRequestId) {
      const trip = await this.repository.findTravelRequestForClaim(tenantId, dto.travelRequestId);
      if (!trip || trip.employeeId !== employee.id || !["Approved", "Completed"].includes(trip.status)) {
        throw new ValidationAppError([
          { field: "travelRequestId", code: "INVALID_TRIP", message: "travelRequestId must be one of your own approved trips." },
        ]);
      }
    }

    if (!dto.acknowledgeDuplicate && (await this.repository.findDuplicate(tenantId, employee.id, expenseDate, amount, dto.category))) {
      throw stateConflict(
        "An identical claim (same date, amount and category) already exists. Resubmit with acknowledgeDuplicate=true if this is intentional.",
        "Duplicate",
      );
    }

    // Grade/Designation/Department-scoped category-cap check — warn-only,
    // never blocks (no live tenant has an ExpensePolicy configured today).
    const expensePolicy = await this.expensePolicyRepository.findEffective(tenantId, {
      gradeId: employee.gradeId,
      designationId: employee.designationId,
      departmentId: employee.departmentId,
    });
    const warning = checkCategoryCap({ category: dto.category, amount }, expensePolicy);

    // Tenants with no configured Approval Matrix rule (every tenant today) fall straight
    // through to the original single-hop resolveApprover() — zero behavior change.
    const matchedRule = await this.approvalMatrixRunner.findEffectiveRule(
      tenantId,
      WORKFLOW_TYPE,
      { gradeId: employee.gradeId, designationId: employee.designationId },
      amount,
    );

    if (!matchedRule) {
      const { approverEmployeeId, approverUserId } = await this.resolveApprover(tenantId, employee.managerId);

      const claim = await this.repository.create(tenantId, {
        employeeId: employee.id,
        category: dto.category,
        amount,
        expenseDate: new Date(dto.expenseDate),
        merchant: dto.merchant,
        businessPurpose: dto.businessPurpose,
        approverId: approverEmployeeId,
        travelRequestId: dto.travelRequestId,
        receiptFileId: dto.receiptFileId,
        distanceKm: dto.distanceKm,
        vehicleType: dto.vehicleType,
        gstAmount: dto.gstAmount,
        gstNumber: dto.gstNumber,
        policyViolation: warning,
      });

      if (approverUserId) {
        await this.notificationService.notify(tenantId, approverUserId, {
          type: "expense.claim.submitted",
          title: "New expense claim",
          body: `${employee.legalName} submitted a ${dto.category} claim for ₹${amount.toLocaleString("en-IN")}.`,
          linkPath: "/expenses",
        });
      }

      return { ...claim, warning };
    }

    // Matrix-driven: create the claim first (approverId starts null), then resolve the
    // chain's first step against it as the ApprovalInstance's polymorphic sourceId.
    const claim = await this.repository.create(tenantId, {
      employeeId: employee.id,
      category: dto.category,
      amount,
      expenseDate: new Date(dto.expenseDate),
      merchant: dto.merchant,
      businessPurpose: dto.businessPurpose,
      approverId: null,
      travelRequestId: dto.travelRequestId,
      receiptFileId: dto.receiptFileId,
      distanceKm: dto.distanceKm,
      vehicleType: dto.vehicleType,
      gstAmount: dto.gstAmount,
      gstNumber: dto.gstNumber,
      policyViolation: warning,
    });

    const runnerEmployee = { id: employee.id, managerId: employee.managerId, gradeId: employee.gradeId, designationId: employee.designationId };
    const result = await this.approvalMatrixRunner.startInstance(tenantId, WORKFLOW_TYPE, claim.id, matchedRule, runnerEmployee);

    if (result.finalStatus === "Approved") {
      // Every step in the matched rule resolved to Skipped — no possible approver.
      await this.repository.finalizeAuto(tenantId, claim.id, "Approved");
      return { ...claim, status: "Approved" as const, warning };
    }

    const currentStep = result.currentStep!;
    await this.repository.updateApprover(tenantId, claim.id, currentStep.approverEmployeeId);

    if (currentStep.approverUserId) {
      await this.notificationService.notify(tenantId, currentStep.approverUserId, {
        type: "expense.claim.submitted",
        title: "New expense claim",
        body: `${employee.legalName} submitted a ${dto.category} claim for ₹${amount.toLocaleString("en-IN")}.`,
        linkPath: "/expenses",
      });
    } else if (currentStep.roleName) {
      const roleUsers = await this.authRepository.findUsersWithAnyRole(tenantId, [currentStep.roleName]);
      await Promise.all(
        roleUsers.map((u) =>
          this.notificationService.notify(tenantId, u.id, {
            type: "expense.claim.submitted",
            title: "New expense claim",
            body: `${employee.legalName} submitted a ${dto.category} claim for ₹${amount.toLocaleString("en-IN")}.`,
            linkPath: "/expenses",
          }),
        ),
      );
    }

    return { ...claim, approverId: currentStep.approverEmployeeId, warning };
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
    const claim = await this.repository.findById(tenantId, id);
    if (!claim) {
      throw new NotFoundAppError("OBJ-EXPENSE-CLAIM", "Expense claim not found.");
    }

    const instance = await this.approvalInstanceRepository.findBySource(tenantId, WORKFLOW_TYPE, id);
    const currentStep = instance?.steps.find((s) => s.stepOrder === instance.currentStepOrder && s.status === "Pending");

    const user = await this.authRepository.findUserById(tenantId, userId);
    if (violatesSegregationOfDuties(claim.employeeId, user?.employeeId)) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const isAssignedApprover = currentStep
      ? currentStep.stepType !== "Role" && !!user?.employeeId && user.employeeId === currentStep.approverEmployeeId
      : !!user?.employeeId && user.employeeId === claim.approverId;
    const isRoleAuthorized = !!currentStep?.roleName && !!user?.roles.includes(currentStep.roleName);
    const isAdminOverride = !!user?.roles.some((role) => role === "org_admin" || role === "hr_ops");
    const assignedApproverId = currentStep ? currentStep.approverEmployeeId : claim.approverId;
    let isDelegatedApprover = false;
    if (!isAssignedApprover && !isRoleAuthorized && !isAdminOverride && assignedApproverId) {
      const approverUser = await this.authRepository.findUserByEmployeeId(tenantId, assignedApproverId);
      isDelegatedApprover = !!approverUser && (await this.delegationService.isDelegated(tenantId, userId, approverUser.id, "ExpenseApproval"));
    }
    if (!isAssignedApprover && !isRoleAuthorized && !isAdminOverride && !isDelegatedApprover) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (claim.status !== "Pending") {
      throw stateConflict(`This claim is already ${claim.status.toLowerCase()}.`, claim.status);
    }

    let finalDecision: Decision = decision;
    if (instance && currentStep && decision === "Approved") {
      const rule = await this.approvalMatrixRuleRepository.findById(tenantId, instance.ruleId!);
      const requester = await this.employeeRepository.findById(tenantId, claim.employeeId);
      const runnerEmployee = {
        id: claim.employeeId,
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
        await this.repository.updateApprover(tenantId, id, result.currentStep!.approverEmployeeId);
        const nextStep = result.currentStep!;
        if (nextStep.approverUserId) {
          await this.notificationService.notify(tenantId, nextStep.approverUserId, {
            type: "expense.claim.submitted",
            title: "Expense claim awaiting your approval",
            body: `A ${claim.category} claim for ₹${claim.amount.toLocaleString("en-IN")} needs your approval.`,
            linkPath: "/expenses",
          });
        } else if (nextStep.roleName) {
          const roleUsers = await this.authRepository.findUsersWithAnyRole(tenantId, [nextStep.roleName]);
          await Promise.all(
            roleUsers.map((u) =>
              this.notificationService.notify(tenantId, u.id, {
                type: "expense.claim.submitted",
                title: "Expense claim awaiting your approval",
                body: `A ${claim.category} claim for ₹${claim.amount.toLocaleString("en-IN")} needs your approval.`,
                linkPath: "/expenses",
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
      throw stateConflict("This claim was already decided or cancelled.", "Decided");
    }

    const employeeUser = await this.authRepository.findUserByEmployeeId(tenantId, claim.employeeId);
    if (employeeUser) {
      await this.notificationService.notify(tenantId, employeeUser.id, {
        type: `expense.claim.${finalDecision.toLowerCase()}`,
        title: `Expense claim ${finalDecision.toLowerCase()}`,
        body: `Your ${claim.category} claim for ₹${claim.amount.toLocaleString("en-IN")} was ${finalDecision.toLowerCase()}.`,
        linkPath: "/expenses",
      });
    }

    await this.webhookDispatchService.dispatch(tenantId, `expense.claim.${finalDecision.toLowerCase()}`, {
      claimId: id,
      employeeId: claim.employeeId,
      category: claim.category,
      amount: claim.amount,
      status: finalDecision,
    });

    const decided = await this.repository.findById(tenantId, id);

    // "Budget approvals" catalog gap closure — warn-never-block, same
    // convention as ExpensePolicyCategoryCap: approving this claim still
    // succeeds even if it pushes the department over its allocated budget,
    // but the approver now sees that it did.
    let budgetWarning: string | undefined;
    if (finalDecision === "Approved") {
      const requester = await this.employeeRepository.findById(tenantId, claim.employeeId);
      if (requester?.departmentId) {
        const periodYear = new Date().getUTCFullYear();
        const [allocation, spend] = await Promise.all([
          this.departmentBudgetRepository.findAllocation(tenantId, requester.departmentId, periodYear),
          this.departmentBudgetRepository.getSpend(tenantId, requester.departmentId, periodYear),
        ]);
        if (allocation) {
          const spentTotal = spend.expenseTotal + spend.perDiemTotal + spend.travelAdvanceTotal;
          if (spentTotal > allocation.allocatedAmount) {
            budgetWarning = `Approving this claim brings ${requester.department?.name ?? "this department"}'s ${periodYear} spend to ₹${spentTotal.toLocaleString("en-IN")}, over its ₹${allocation.allocatedAmount.toLocaleString("en-IN")} allocation.`;
          }
        }
      }
    }

    return { ...decided, budgetWarning };
  }

  async cancel(id: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const count = await this.repository.cancel(tenantId, id, employee.id);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-EXPENSE-CLAIM", "Claim not found, not yours, or no longer pending.");
    }
  }

  /** Admin-only stand-in for the whole Reimbursements submodule — see schema.prisma's ExpenseClaim comment. */
  async markPaid(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const claim = await this.repository.findById(tenantId, id);
    if (!claim) {
      throw new NotFoundAppError("OBJ-EXPENSE-CLAIM", "Expense claim not found.");
    }
    const count = await this.repository.markPaid(tenantId, id);
    if (count === 0) {
      throw stateConflict("Only an Approved claim can be marked as paid.", claim.status);
    }
    return this.repository.findById(tenantId, id);
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async listViolations() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findViolations(tenantId);
  }

  async acknowledgeViolation(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const count = await this.repository.acknowledgeViolation(tenantId, id, userId);
    if (count === 0) {
      throw new NotFoundAppError("OBJ-EXPENSE-CLAIM", "Expense claim not found or has no policy violation.");
    }
    return this.repository.findById(tenantId, id);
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
