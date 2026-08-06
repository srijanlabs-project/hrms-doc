import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateDisasterRecoveryPlanDto } from "./dto/create-disaster-recovery-plan.dto";
import { DisasterRecoveryPlanRepository } from "./disaster-recovery-plan.repository";

/**
 * "Disaster-recovery readiness" catalog gap closure — same governance-ledger
 * spirit as ReleaseRecord: tracks DR planning/readiness, not a real
 * automated failover mechanism (no multi-region infrastructure exists here).
 */
@Injectable()
export class DisasterRecoveryPlanService {
  constructor(
    private readonly repository: DisasterRecoveryPlanRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateDisasterRecoveryPlanDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, dto);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async activate(id: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.findOrThrow(tenantId, id);
    return this.repository.activate(tenantId, id);
  }

  async recordTest(id: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.findOrThrow(tenantId, id);
    return this.repository.recordTest(tenantId, id);
  }

  private async findOrThrow(tenantId: string, id: string) {
    const plan = await this.repository.findById(tenantId, id);
    if (!plan) {
      throw new NotFoundAppError("OBJ-DISASTER-RECOVERY-PLAN", "Disaster recovery plan not found.");
    }
    return plan;
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
