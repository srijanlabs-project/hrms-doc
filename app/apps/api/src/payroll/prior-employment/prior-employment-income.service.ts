import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { UpsertPriorEmploymentIncomeDto } from "./dto/upsert-prior-employment-income.dto";
import { PriorEmploymentIncomeRepository } from "./prior-employment-income.repository";

/** "Form 12B aggregation for mid-year joiners" catalog gap closure. */
@Injectable()
export class PriorEmploymentIncomeService {
  constructor(
    private readonly repository: PriorEmploymentIncomeRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async listForEmployee(employeeId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForEmployee(tenantId, employeeId);
  }

  async upsert(employeeId: string, dto: UpsertPriorEmploymentIncomeDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.upsert(tenantId, employeeId, dto);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
