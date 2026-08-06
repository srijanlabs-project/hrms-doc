import { Injectable } from "@nestjs/common";
import { ApprovalMatrixRunnerService } from "../../approval-matrix/approval-matrix-runner.service";
import { ApprovalInstanceRepository } from "../../approval-matrix/instance/approval-instance.repository";
import { ApprovalMatrixRuleRepository } from "../../approval-matrix/rule/approval-matrix-rule.repository";
import { AuthRepository } from "../../auth/auth.repository";
import { EmployeeRepository } from "../../people/employee/employee.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateRequisitionDto } from "./dto/create-requisition.dto";
import { RequisitionRepository } from "./requisition.repository";

const WORKFLOW_TYPE = "RequisitionApproval";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-REQUISITION-001",
    code: "REQUISITION-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-REQUISITION",
    details: { currentState },
  });
}

/**
 * v1 slice of docs/08-submodule-specifications/06-recruitment-and-ats/02-requisitions.md:
 * a linear Draft -> Approved -> Published -> Closed lifecycle. Hold, cancel,
 * reopen, amendment history, and quantity-override authorization are
 * deferred — see schema.prisma's Requisition comment for the full state
 * collapse. "Requisition approval depth" gap closure: create()/approve() now
 * check ApprovalMatrixRunnerService.findEffectiveRule() first, exactly like
 * Leave/Expense — a tenant with no matching rule (every tenant today) falls
 * straight through to the original single-hop hiringManagerId check below,
 * zero behavior change.
 */
@Injectable()
export class RequisitionService {
  constructor(
    private readonly repository: RequisitionRepository,
    private readonly requestContext: RequestContextService,
    private readonly authRepository: AuthRepository,
    private readonly employeeRepository: EmployeeRepository,
    private readonly approvalMatrixRunner: ApprovalMatrixRunnerService,
    private readonly approvalInstanceRepository: ApprovalInstanceRepository,
    private readonly approvalMatrixRuleRepository: ApprovalMatrixRuleRepository,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  /** Manager Self-Service "Hiring approvals" surface — this manager's own pending requisitions only. */
  async listPendingForMe() {
    const { tenantId, userId } = this.requireAuthenticated();
    const user = await this.authRepository.findUserById(tenantId, userId);
    if (!user?.employeeId) return [];
    return this.repository.findPendingForHiringManager(tenantId, user.employeeId);
  }

  async getById(id: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.findOrThrow(tenantId, id);
  }

  async create(dto: CreateRequisitionDto) {
    const { tenantId } = this.requireAuthenticated();
    let requisition;
    try {
      requisition = await this.repository.create(tenantId, {
        code: dto.code,
        title: dto.title,
        departmentId: dto.departmentId,
        hiringManagerId: dto.hiringManagerId,
        headcount: dto.headcount,
        compensationMin: dto.compensationMin,
        compensationMax: dto.compensationMax,
        targetJoinDate: dto.targetJoinDate ? new Date(dto.targetJoinDate) : undefined,
        isInternal: dto.isInternal ?? false,
        assessmentTimeLimitMinutes: dto.assessmentTimeLimitMinutes,
        assessmentPassingScore: dto.assessmentPassingScore,
      });
    } catch {
      throw stateConflict(`A requisition with code "${dto.code}" already exists.`, "Duplicate");
    }

    if (dto.hiringManagerId) {
      const hiringManager = await this.employeeRepository.findById(tenantId, dto.hiringManagerId);
      const employeeScope = { gradeId: hiringManager?.gradeId ?? null, designationId: hiringManager?.designationId ?? null };
      const matchedRule = await this.approvalMatrixRunner.findEffectiveRule(tenantId, WORKFLOW_TYPE, employeeScope);
      if (matchedRule) {
        await this.approvalMatrixRunner.startInstance(tenantId, WORKFLOW_TYPE, requisition.id, matchedRule, {
          id: dto.hiringManagerId,
          managerId: hiringManager?.managerId ?? null,
          gradeId: hiringManager?.gradeId ?? null,
          designationId: hiringManager?.designationId ?? null,
        });
      }
    }
    return requisition;
  }

  /**
   * Manager Self-Service "Hiring approvals" gap closure: previously
   * org_admin/hr_ops only. A manager may now also approve, but only the
   * requisition's own linked hiringManager — not any manager — mirroring
   * the object-level ownership check pattern used by Leave/Expense decide().
   */
  async approve(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const requisition = await this.findOrThrow(tenantId, id);
    if (requisition.status !== "Draft") {
      throw stateConflict("Only Draft requisitions can be approved.", requisition.status);
    }

    const instance = await this.approvalInstanceRepository.findBySource(tenantId, WORKFLOW_TYPE, id);
    const currentStep = instance?.steps.find((s) => s.stepOrder === instance.currentStepOrder && s.status === "Pending");

    const user = await this.authRepository.findUserById(tenantId, userId);
    const isAssignedApprover = currentStep
      ? currentStep.stepType !== "Role" && !!user?.employeeId && user.employeeId === currentStep.approverEmployeeId
      : !!user?.employeeId && user.employeeId === requisition.hiringManagerId;
    const isRoleAuthorized = !!currentStep?.roleName && !!user?.roles.includes(currentStep.roleName);
    const isAdminOverride = !!user?.roles.some((role) => role === "org_admin" || role === "hr_ops");
    if (!isAssignedApprover && !isRoleAuthorized && !isAdminOverride) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }

    if (instance && currentStep && requisition.hiringManagerId) {
      const rule = await this.approvalMatrixRuleRepository.findById(tenantId, instance.ruleId!);
      const hiringManager = await this.employeeRepository.findById(tenantId, requisition.hiringManagerId);
      const result = await this.approvalMatrixRunner.advanceStep(
        tenantId,
        instance.id,
        currentStep.id,
        currentStep.stepOrder,
        rule!,
        {
          id: requisition.hiringManagerId,
          managerId: hiringManager?.managerId ?? null,
          gradeId: hiringManager?.gradeId ?? null,
          designationId: hiringManager?.designationId ?? null,
        },
        userId,
      );
      if (result.finalStatus === "Pending") {
        // More steps remain — stays Draft, next assigned approver picks it up.
        return requisition;
      }
    }

    return this.repository.updateStatus(tenantId, id, {
      status: "Approved",
      approvedByUserId: userId,
      approvedAt: new Date(),
    });
  }

  async publish(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const requisition = await this.findOrThrow(tenantId, id);
    if (requisition.status !== "Approved") {
      throw stateConflict("Only Approved requisitions can be published.", requisition.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Published", publishedAt: new Date() });
  }

  async close(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const requisition = await this.findOrThrow(tenantId, id);
    if (requisition.status === "Closed" || requisition.status === "Cancelled") {
      throw stateConflict("This requisition is already closed.", requisition.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Closed", closedAt: new Date() });
  }

  private async findOrThrow(tenantId: string, id: string) {
    const requisition = await this.repository.findById(tenantId, id);
    if (!requisition) {
      throw new NotFoundAppError("OBJ-REQUISITION", "Requisition not found.");
    }
    return requisition;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
