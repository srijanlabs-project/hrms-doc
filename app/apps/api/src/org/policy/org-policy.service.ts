import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { NotFoundAppError, TenantBoundaryError } from "../../platform/errors/errors";
import { AcknowledgeOrgPolicyDto } from "./dto/acknowledge-org-policy.dto";
import { CreateOrgPolicyDto } from "./dto/create-org-policy.dto";
import { OrgPolicyRepository } from "./org-policy.repository";

/**
 * "Organization policies" catalog gap closure — Draft->Active->Archived
 * versioning (same convention as LeavePolicy) plus employee acknowledgment
 * (same typed-full-name convention as DocumentSignature).
 */
@Injectable()
export class OrgPolicyService {
  constructor(
    private readonly repository: OrgPolicyRepository,
    private readonly requestContext: RequestContextService,
    private readonly audit: AuditService,
    private readonly currentEmployee: CurrentEmployeeService,
  ) {}

  /** HR sees every version (Draft/Active/Archived); employees only see policies that are in force. */
  async list() {
    const all = await this.repository.findAll(this.requireTenantId());
    const isHr = this.requestContext.roles.some((r) => r === "org_admin" || r === "hr_ops");
    return isHr ? all : all.filter((p) => p.status === "Active");
  }

  async create(dto: CreateOrgPolicyDto) {
    return this.repository.create(this.requireTenantId(), dto);
  }

  async archive(id: string) {
    const tenantId = this.requireTenantId();
    const policy = await this.repository.findById(tenantId, id);
    if (!policy) {
      throw new NotFoundAppError("OBJ-ORG-POLICY", "Policy not found.");
    }
    const archived = await this.repository.archive(tenantId, id);
    await this.audit.record({
      entityType: "OrgPolicy",
      entityId: id,
      action: "OrgPolicy.archive",
      before: { status: policy.status },
      after: { status: "Archived" },
    });
    return archived;
  }

  async publish(id: string) {
    const tenantId = this.requireTenantId();
    const draft = await this.repository.findById(tenantId, id);
    if (!draft) {
      throw new NotFoundAppError("OBJ-ORG-POLICY", "Policy not found.");
    }
    if (draft.status !== "Draft") {
      throw new AppError({
        errorRef: "ERR-ORG-010",
        code: "ORG-010",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: `Only a Draft policy can be published (current: ${draft.status}).`,
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-ORG-POLICY",
        details: { currentState: draft.status },
      });
    }
    const previous = await this.repository.findActiveAtSameScope(tenantId, draft);
    const nextVersion = (previous?.version ?? 0) + 1;
    return this.repository.publish(tenantId, id, previous?.id ?? null, nextVersion);
  }

  async acknowledge(id: string, dto: AcknowledgeOrgPolicyDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const policy = await this.repository.findById(tenantId, id);
    if (!policy) {
      throw new NotFoundAppError("OBJ-ORG-POLICY", "Policy not found.");
    }
    const existing = await this.repository.findAcknowledgment(tenantId, id, employee.id);
    if (existing) {
      return existing;
    }
    return this.repository.createAcknowledgment(tenantId, id, employee.id, dto.acknowledgedName);
  }

  async listAcknowledgments(id: string) {
    const tenantId = this.requireTenantId();
    return this.repository.findAcknowledgmentsForPolicy(tenantId, id);
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
