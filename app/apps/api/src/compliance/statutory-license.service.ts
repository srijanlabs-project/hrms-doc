import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../platform/context/request-context.service";
import { AuthenticationAppError } from "../platform/errors/errors";
import type { CreateStatutoryLicenseDto } from "./dto/create-statutory-license.dto";
import { StatutoryLicenseRepository } from "./statutory-license.repository";

/**
 * "Shops and establishment / Factory / Country-specific compliance" catalog
 * gap closure — one shared type-tagged model with real license lifecycle
 * fields, replacing the plain category string on ComplianceObligation for
 * these three catalog items. Recurring statutory filings (PF/ESIC/TDS) stay
 * on ComplianceObligation, untouched.
 */
@Injectable()
export class StatutoryLicenseService {
  constructor(
    private readonly repository: StatutoryLicenseRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async create(dto: CreateStatutoryLicenseDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, {
      licenseType: dto.licenseType,
      registrationNumber: dto.registrationNumber,
      issuingAuthority: dto.issuingAuthority,
      jurisdiction: dto.jurisdiction,
      validFrom: new Date(dto.validFrom),
      validUntil: new Date(dto.validUntil),
      renewalReminderDays: dto.renewalReminderDays,
    });
  }

  async listDueForRenewal() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findDueForRenewal(tenantId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
