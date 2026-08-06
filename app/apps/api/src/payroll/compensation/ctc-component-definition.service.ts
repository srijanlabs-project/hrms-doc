import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError } from "../../platform/errors/errors";
import { CtcComponentDefinitionRepository } from "./ctc-component-definition.repository";
import type { CreateCtcComponentDefinitionDto } from "./dto/create-ctc-component-definition.dto";

function componentCodeConflict(code: string) {
  return new AppError({
    errorRef: "ERR-CTCCOMPONENT-001",
    code: "CTCCOMPONENT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message: `A CTC component with code "${code}" already exists.`,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-CTC-COMPONENT-DEFINITION",
  });
}

/**
 * Tenant catalog of CTC structure components (Basic/HRA/LTA/Conveyance/
 * Medical/Special Allowance) — deliberately separate from PayComponent
 * (ad hoc one-off perks/deductions, not effective-dated). This catalog
 * defines *what* components exist; CompensationService.setCtcStructure()
 * resolves *how much* each is worth for a given employee/period.
 */
@Injectable()
export class CtcComponentDefinitionService {
  constructor(
    private readonly repository: CtcComponentDefinitionRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateCtcComponentDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findByCode(tenantId, dto.code);
    if (existing) {
      throw componentCodeConflict(dto.code);
    }
    return this.repository.create(tenantId, dto);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.list(tenantId);
  }

  /**
   * Seeds the standard India-payroll starter set for a tenant that hasn't
   * defined any CTC components yet — a one-click bootstrap so an admin isn't
   * forced to hand-type six catalog rows before they can use CTC structuring
   * at all. No-ops per code if it already exists (idempotent).
   */
  async ensureDefaults() {
    const { tenantId } = this.requireAuthenticated();
    const defaults = [
      { code: "BASIC", name: "Basic", calculationBasis: "PercentOfCTC", sequence: 1 },
      { code: "HRA", name: "House Rent Allowance", calculationBasis: "PercentOfBasic", sequence: 2 },
      { code: "LTA", name: "Leave Travel Allowance", calculationBasis: "FlatAmount", sequence: 3 },
      { code: "CONVEYANCE", name: "Conveyance Allowance", calculationBasis: "FlatAmount", sequence: 4 },
      { code: "MEDICAL", name: "Medical Allowance", calculationBasis: "FlatAmount", sequence: 5 },
      { code: "SPECIAL_ALLOWANCE", name: "Special Allowance", calculationBasis: "PercentOfCTC", sequence: 6 },
    ];
    for (const def of defaults) {
      const existing = await this.repository.findByCode(tenantId, def.code);
      if (!existing) {
        await this.repository.create(tenantId, def);
      }
    }
    return this.repository.list(tenantId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
