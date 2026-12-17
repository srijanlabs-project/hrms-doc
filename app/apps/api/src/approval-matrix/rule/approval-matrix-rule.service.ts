import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuditService } from "../../platform/audit/audit.service";
import { AppError } from "../../platform/errors/app-error";
import { NotFoundAppError, TenantBoundaryError } from "../../platform/errors/errors";
import { ApprovalMatrixRuleRepository, type RuleUpdate, type RuleWithSteps } from "./approval-matrix-rule.repository";
import { assertValidRuleShape } from "./approval-matrix-rule.validation";
import type { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";
import type { UpdateApprovalMatrixRuleDto } from "./dto/update-approval-matrix-rule.dto";

const summarize = (r: RuleWithSteps) => ({
  workflowType: r.workflowType,
  matchScope: r.matchScope,
  matchScopeId: r.matchScopeId,
  minAmount: r.minAmount,
  maxAmount: r.maxAmount,
  status: r.status,
  steps: r.steps.map((s) => ({ stepOrder: s.stepOrder, stepType: s.stepType, roleName: s.roleName })),
});

function inFlightError(count: number, what: string): AppError {
  return new AppError({
    errorRef: "ERR-APPROVAL-MATRIX-IN-FLIGHT-001",
    code: "APPROVAL-MATRIX-IN-FLIGHT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message: `${count} request(s) are still being approved under this rule, so you cannot ${what}. Archive the rule and create a new one instead, or wait until they are decided.`,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-APPROVAL-MATRIX-RULE",
  });
}
/** org_admin/hr_ops only — see controller's @Roles guard. Configuration surface for the Approval Matrix. */
@Injectable()
export class ApprovalMatrixRuleService {
  constructor(
    private readonly repository: ApprovalMatrixRuleRepository,
    private readonly requestContext: RequestContextService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async create(dto: CreateApprovalMatrixRuleDto) {
    assertValidRuleShape({ ...dto, matchScope: dto.matchScope ?? "Tenant" });
    // Amount bands only apply to expense approvals; for leave they are ignored (stored as null).
    const normalised = dto.workflowType === "LeaveApproval" ? { ...dto, minAmount: undefined, maxAmount: undefined } : dto;
    const created = await this.repository.create(this.requireTenantId(), normalised);
    await this.audit.record({ entityType: "ApprovalMatrixRule", entityId: created.id, action: "Created", after: summarize(created) });
    return created;
  }

  /** org_admin only (controller). Steps are frozen while requests are mid-approval on the rule — advancing them reads the live step list. */
  async update(id: string, dto: UpdateApprovalMatrixRuleDto) {
    const tenantId = this.requireTenantId();
    const existing = await this.get(id);

    const matchScope = dto.matchScope ?? existing.matchScope;
    const next: RuleUpdate = {};
    if (dto.matchScope !== undefined) next.matchScope = dto.matchScope;
    if (dto.matchScope !== undefined || dto.matchScopeId !== undefined) {
      next.matchScopeId = matchScope === "Tenant" ? null : dto.matchScopeId !== undefined ? dto.matchScopeId : existing.matchScopeId;
    }
    if (dto.minAmount !== undefined) next.minAmount = dto.minAmount;
    if (dto.maxAmount !== undefined) next.maxAmount = dto.maxAmount;
    if (existing.workflowType === "LeaveApproval") {
      if (next.minAmount !== undefined) next.minAmount = null;
      if (next.maxAmount !== undefined) next.maxAmount = null;
    }
    if (dto.status !== undefined) next.status = dto.status;
    if (dto.steps !== undefined) next.steps = dto.steps;

    assertValidRuleShape({
      workflowType: existing.workflowType,
      matchScope,
      matchScopeId: next.matchScopeId !== undefined ? next.matchScopeId : existing.matchScopeId,
      minAmount: next.minAmount !== undefined ? next.minAmount : existing.minAmount,
      maxAmount: next.maxAmount !== undefined ? next.maxAmount : existing.maxAmount,
      steps: next.steps ?? existing.steps,
    });

    if (next.steps) {
      const inFlight = await this.repository.countPendingInstances(tenantId, id);
      if (inFlight > 0) throw inFlightError(inFlight, "change its approval steps");
    }
    const updated = await this.repository.update(tenantId, id, next);
    await this.audit.record({ entityType: "ApprovalMatrixRule", entityId: id, action: "Updated", before: summarize(existing), after: summarize(updated) });
    return updated;
  }

  /** org_admin only (controller). Soft delete; refused while requests are mid-approval on the rule. */
  async remove(id: string) {
    const tenantId = this.requireTenantId();
    const existing = await this.get(id);
    const inFlight = await this.repository.countPendingInstances(tenantId, id);
    if (inFlight > 0) throw inFlightError(inFlight, "delete it");
    await this.repository.softDelete(tenantId, id);
    await this.audit.record({ entityType: "ApprovalMatrixRule", entityId: id, action: "Deleted", before: summarize(existing) });
    return { deleted: true };
  }

  async get(id: string) {
    const tenantId = this.requireTenantId();
    const rule = await this.repository.findById(tenantId, id);
    if (!rule) {
      throw new NotFoundAppError("OBJ-APPROVAL-MATRIX-RULE", "Approval matrix rule not found.");
    }
    return rule;
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
