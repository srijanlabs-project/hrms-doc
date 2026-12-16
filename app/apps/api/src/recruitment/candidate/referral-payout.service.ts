import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { assertNotOwnRecord } from "../../platform/security/segregation-of-duties";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateReferralPayoutDto } from "./dto/create-referral-payout.dto";
import { ReferralPayoutRepository } from "./referral-payout.repository";

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-REFERRAL-PAYOUT-001",
    code: "REFERRAL-PAYOUT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-REFERRAL-PAYOUT",
  });
}

/**
 * Referral bonus/payout tracking gap closure — no benefits/payroll linkage
 * (referral.service.ts's original limitation): a payout is a standalone
 * record HR marks Eligible then Paid, surfaced for manual inclusion in a
 * payroll run rather than an automatic deduction/addition.
 */
@Injectable()
export class ReferralPayoutService {
  constructor(
    private readonly repository: ReferralPayoutRepository,
    private readonly requestContext: RequestContextService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listEligibleCandidates() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findEligibleCandidates(tenantId);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async create(dto: CreateReferralPayoutDto) {
    const { tenantId } = this.requireAuthenticated();
    const eligible = await this.repository.findEligibleCandidates(tenantId);
    const candidate = eligible.find((c) => c.id === dto.candidateId);
    if (!candidate || !candidate.referredByEmployeeId) {
      throw stateConflict("This candidate is not eligible for a referral payout (not hired, not a referral, or already has one).");
    }
    return this.repository.create(tenantId, {
      candidateId: dto.candidateId,
      referredByEmployeeId: candidate.referredByEmployeeId,
      bonusAmount: dto.bonusAmount,
    });
  }

  async markPaid(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const payout = await this.repository.findById(tenantId, id);
    if (!payout) {
      throw new NotFoundAppError("OBJ-REFERRAL-PAYOUT", "Referral payout not found.");
    }
    // Nobody decides on their own record — not even HR.
    await assertNotOwnRecord(this.authRepository, this.requestContext.correlationId, tenantId, userId, payout.referredByEmployeeId);
    if (payout.status === "Paid") {
      throw stateConflict("This referral payout has already been paid.");
    }
    return this.repository.markPaid(tenantId, id, userId);
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
