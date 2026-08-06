import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreateExpensePolicyDto } from "./dto/create-expense-policy.dto";
import { ExpensePolicyRepository } from "./expense-policy.repository";

/**
 * Grade/Designation/Department-scoped travel-class/hotel-tier/category-cap
 * limits — closes the second half of the Gap Register's "Grade/designation-
 * linked policy tiers" P0 item (per-diem grade-scoping shipped earlier).
 * Warn-only, enforced in ItinerarySegmentService and ExpenseClaimService.
 */
@Injectable()
export class ExpensePolicyService {
  constructor(
    private readonly repository: ExpensePolicyRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.list(tenantId);
  }

  async create(dto: CreateExpensePolicyDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, {
      scope: dto.scope ?? "Tenant",
      scopeId: dto.scope && dto.scope !== "Tenant" ? dto.scopeId : undefined,
      maxTravelClass: dto.maxTravelClass,
      maxHotelStarRating: dto.maxHotelStarRating,
      categoryCaps: dto.categoryCaps ?? [],
    });
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
