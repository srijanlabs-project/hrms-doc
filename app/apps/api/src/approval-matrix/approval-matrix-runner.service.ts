import { Injectable } from "@nestjs/common";
import type { ApprovalMatrixStep, ApprovalStepInstance } from "@prisma/client";
import { AuthRepository } from "../auth/auth.repository";
import { ManagerChainService } from "../people/employee/manager-chain.service";
import { ApprovalInstanceRepository, type NewStepInstance } from "./instance/approval-instance.repository";
import { ApprovalMatrixRuleRepository, type RuleWithSteps } from "./rule/approval-matrix-rule.repository";

export type RunnerEmployee = {
  id: string;
  managerId: string | null;
  gradeId: string | null;
  designationId: string | null;
};

export type AdvanceResult = { currentStep: ApprovalStepInstance | null; finalStatus: "Pending" | "Approved" };

const SKIP_LEVEL_HOPS = 2;

/**
 * Foundation Phase 1 orchestration: resolves an ApprovalMatrixRule's ordered
 * steps into a runtime ApprovalInstance/ApprovalStepInstance chain. Leave and
 * Expense both call into this instead of duplicating manager-chain logic.
 * A step that resolves to nobody (e.g. SkipLevelManager on a 1-level-deep org
 * chart) is recorded Skipped and auto-advanced past — it never blocks a
 * request just because the org chart is shallow. If every step in a rule
 * skips (or a rule somehow has zero steps), the whole instance finalizes as
 * Approved rather than getting stuck with no possible approver.
 */
@Injectable()
export class ApprovalMatrixRunnerService {
  constructor(
    private readonly ruleRepository: ApprovalMatrixRuleRepository,
    private readonly instanceRepository: ApprovalInstanceRepository,
    private readonly managerChainService: ManagerChainService,
    private readonly authRepository: AuthRepository,
  ) {}

  /** Returns null when the tenant has no matching rule — the caller must fall back to the pre-matrix single-hop resolveApprover(). */
  findEffectiveRule(
    tenantId: string,
    workflowType: string,
    employee: { gradeId: string | null; designationId: string | null },
    amount?: number,
  ): Promise<RuleWithSteps | null> {
    return this.ruleRepository.findEffective(tenantId, workflowType, employee, amount);
  }

  async startInstance(
    tenantId: string,
    workflowType: string,
    sourceId: string,
    rule: RuleWithSteps,
    employee: RunnerEmployee,
  ): Promise<AdvanceResult> {
    const instance = await this.instanceRepository.create(tenantId, { workflowType, sourceId, ruleId: rule.id });
    return this.advanceToNextResolvableStep(tenantId, instance.id, rule.steps, 1, employee);
  }

  /** Marks the currently-pending step Approved (rejection is handled by the caller finalizing the whole request directly — one rejection kills the chain), then resolves forward. */
  async advanceStep(
    tenantId: string,
    instanceId: string,
    currentStepInstanceId: string,
    currentStepOrder: number,
    rule: RuleWithSteps,
    employee: RunnerEmployee,
    decidedByUserId: string,
    note?: string,
  ): Promise<AdvanceResult> {
    await this.instanceRepository.decideStep(tenantId, currentStepInstanceId, {
      status: "Approved",
      decidedByUserId,
      decisionNote: note,
    });
    return this.advanceToNextResolvableStep(tenantId, instanceId, rule.steps, currentStepOrder + 1, employee);
  }

  private async advanceToNextResolvableStep(
    tenantId: string,
    instanceId: string,
    matrixSteps: ApprovalMatrixStep[],
    startOrder: number,
    employee: RunnerEmployee,
  ): Promise<AdvanceResult> {
    const maxOrder = matrixSteps.reduce((max, s) => Math.max(max, s.stepOrder), 0);
    let order = startOrder;

    while (order <= maxOrder) {
      const matrixStep = matrixSteps.find((s) => s.stepOrder === order);
      if (!matrixStep) {
        order += 1;
        continue;
      }

      const resolved = await this.resolveStep(tenantId, matrixStep, employee);
      const created = await this.instanceRepository.addStep(tenantId, instanceId, resolved);
      await this.instanceRepository.setCurrentStep(tenantId, instanceId, order);

      if (resolved.status === "Pending") {
        return { currentStep: created, finalStatus: "Pending" };
      }
      order += 1;
    }

    await this.instanceRepository.finalizeInstance(tenantId, instanceId, "Approved");
    return { currentStep: null, finalStatus: "Approved" };
  }

  private async resolveStep(
    tenantId: string,
    matrixStep: ApprovalMatrixStep,
    employee: RunnerEmployee,
  ): Promise<NewStepInstance> {
    if (matrixStep.stepType === "Role") {
      return { stepOrder: matrixStep.stepOrder, stepType: "Role", roleName: matrixStep.roleName, status: "Pending" };
    }

    if (matrixStep.stepType === "DirectManager") {
      if (!employee.managerId) {
        return { stepOrder: matrixStep.stepOrder, stepType: matrixStep.stepType, status: "Skipped" };
      }
      const managerUser = await this.authRepository.findUserByEmployeeId(tenantId, employee.managerId);
      return {
        stepOrder: matrixStep.stepOrder,
        stepType: matrixStep.stepType,
        approverEmployeeId: employee.managerId,
        approverUserId: managerUser?.id ?? null,
        status: "Pending",
      };
    }

    if (matrixStep.stepType === "SkipLevelManager") {
      const chain = await this.managerChainService.walk(tenantId, employee.id, SKIP_LEVEL_HOPS);
      const skipLevelManager = chain[SKIP_LEVEL_HOPS - 1];
      if (!skipLevelManager) {
        return { stepOrder: matrixStep.stepOrder, stepType: matrixStep.stepType, status: "Skipped" };
      }
      const managerUser = await this.authRepository.findUserByEmployeeId(tenantId, skipLevelManager.id);
      return {
        stepOrder: matrixStep.stepOrder,
        stepType: matrixStep.stepType,
        approverEmployeeId: skipLevelManager.id,
        approverUserId: managerUser?.id ?? null,
        status: "Pending",
      };
    }

    return { stepOrder: matrixStep.stepOrder, stepType: matrixStep.stepType, status: "Skipped" };
  }
}
