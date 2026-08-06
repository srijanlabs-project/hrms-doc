import { Injectable } from "@nestjs/common";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateManpowerPlanDto } from "./dto/create-manpower-plan.dto";
import { ManpowerPlanRepository } from "./manpower-plan.repository";
import { RequestContextService } from "../../platform/context/request-context.service";

function stateConflict(message: string, currentState: string) {
  return new AppError({
    errorRef: "ERR-MANPOWER-001",
    code: "MANPOWER-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-MANPOWER-PLAN",
    details: { currentState },
  });
}

/**
 * "Manpower planning" catalog gap closure — headcount planning per
 * Department per year, upstream of (but not hard-enforced against)
 * Requisitions. Draft -> Approved/Rejected, org_admin/hr_ops only.
 */
@Injectable()
export class ManpowerPlanService {
  constructor(
    private readonly repository: ManpowerPlanRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateManpowerPlanDto) {
    const { tenantId } = this.requireAuthenticated();
    try {
      return await this.repository.create(tenantId, dto);
    } catch {
      throw stateConflict(
        `A manpower plan for this department in ${dto.periodYear} already exists.`,
        "Duplicate",
      );
    }
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async approve(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const plan = await this.findOrThrow(tenantId, id);
    if (plan.status !== "Draft") {
      throw stateConflict("Only Draft plans can be approved.", plan.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Approved", approvedByUserId: userId, approvedAt: new Date() });
  }

  async reject(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const plan = await this.findOrThrow(tenantId, id);
    if (plan.status !== "Draft") {
      throw stateConflict("Only Draft plans can be rejected.", plan.status);
    }
    return this.repository.updateStatus(tenantId, id, { status: "Rejected" });
  }

  private async findOrThrow(tenantId: string, id: string) {
    const plan = await this.repository.findById(tenantId, id);
    if (!plan) {
      throw new NotFoundAppError("OBJ-MANPOWER-PLAN", "Manpower plan not found.");
    }
    return plan;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
