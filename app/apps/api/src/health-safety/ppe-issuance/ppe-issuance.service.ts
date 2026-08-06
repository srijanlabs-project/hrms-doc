import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreatePpeIssuanceDto } from "./dto/create-ppe-issuance.dto";
import { PpeIssuanceRepository } from "./ppe-issuance.repository";

/**
 * "PPE management tracking" catalog gap closure. Admin-managed only —
 * issuance is logged by hr_ops/org_admin, not self-service, since it
 * represents a physical hand-off of equipment.
 */
@Injectable()
export class PpeIssuanceService {
  constructor(
    private readonly repository: PpeIssuanceRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreatePpeIssuanceDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, {
      employeeId: dto.employeeId,
      ppeType: dto.ppeType,
      issuedAt: new Date(dto.issuedAt),
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      notes: dto.notes,
    });
  }

  async listForEmployee(employeeId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForEmployee(tenantId, employeeId);
  }

  async listAll() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async markReturned(id: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.markReturned(tenantId, id);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
