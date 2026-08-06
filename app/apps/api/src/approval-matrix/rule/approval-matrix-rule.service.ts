import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { NotFoundAppError, TenantBoundaryError } from "../../platform/errors/errors";
import { ApprovalMatrixRuleRepository } from "./approval-matrix-rule.repository";
import type { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";

/** org_admin/hr_ops only — see controller's @Roles guard. Configuration surface for the Approval Matrix. */
@Injectable()
export class ApprovalMatrixRuleService {
  constructor(
    private readonly repository: ApprovalMatrixRuleRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async create(dto: CreateApprovalMatrixRuleDto) {
    return this.repository.create(this.requireTenantId(), dto);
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
