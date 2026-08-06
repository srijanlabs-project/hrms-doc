import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreatePerquisiteValuationDto } from "./dto/create-perquisite-valuation.dto";
import { PerquisiteValuationRepository } from "./perquisite-valuation.repository";

/** Admin-managed only — perquisite value is a company determination, not a self-declared figure. */
@Injectable()
export class PerquisiteValuationService {
  constructor(
    private readonly repository: PerquisiteValuationRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreatePerquisiteValuationDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, dto);
  }

  async listForEmployeeInFy(employeeId: string, financialYear: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForEmployeeInFy(tenantId, employeeId, financialYear);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
