import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { NotFoundAppError, TenantBoundaryError } from "../../platform/errors/errors";
import type { CreateLeavePolicyDto } from "./dto/create-leave-policy.dto";
import { LeavePolicyRepository } from "./leave-policy.repository";

@Injectable()
export class LeavePolicyService {
  constructor(
    private readonly repository: LeavePolicyRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async create(dto: CreateLeavePolicyDto) {
    const tenantId = this.requireTenantId();
    const scope = dto.scope ?? "Tenant";

    // Postgres unique indexes treat NULL as distinct, so the DB constraint alone won't
    // stop two Tenant-scope (scopeId: null) rows for the same leaveType. Scoped rows
    // (Grade/Designation/Department) DO have a non-null scopeId, so the DB unique index
    // already catches those duplicates via the P2002 handler below.
    if (scope === "Tenant") {
      const existing = await this.repository.findByType(tenantId, dto.leaveType);
      // A Draft may coexist with an existing Active/Archived row at the same
      // scope+type — that's the whole point of the draft-then-publish
      // workflow (see LeavePolicyService.publish). Only two Active rows for
      // the same Tenant-scope type would be a real duplicate.
      if (existing && existing.status === "Active" && !dto.asDraft) {
        throw this.duplicateError(dto.leaveType);
      }
    }

    try {
      return await this.repository.create(tenantId, dto);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw this.duplicateError(dto.leaveType);
      }
      throw err;
    }
  }

  /** "Policy draft -> publish -> versioning workflow" catalog gap closure — publishing a Draft archives whatever Active row currently occupies its [leaveType, scope, scopeId] slot and bumps the version. */
  async publish(id: string) {
    const tenantId = this.requireTenantId();
    const draft = await this.repository.findById(tenantId, id);
    if (!draft) {
      throw new NotFoundAppError("OBJ-LEAVE-POLICY", "Leave policy not found.");
    }
    if (draft.status !== "Draft") {
      throw new AppError({
        errorRef: "ERR-LEAVE-002",
        code: "LEAVE-002",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: `Only a Draft policy can be published (current: ${draft.status}).`,
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-LEAVE-POLICY",
        details: { currentState: draft.status },
      });
    }
    const previous = await this.repository.findActiveAtSameScope(tenantId, draft);
    const nextVersion = (previous?.version ?? 0) + 1;
    return this.repository.publish(tenantId, id, previous?.id ?? null, nextVersion);
  }

  private duplicateError(leaveType: string) {
    return new AppError({
      errorRef: "ERR-LEAVE-001",
      code: "LEAVE-001",
      category: "state-conflict",
      severity: "medium",
      httpStatus: 409,
      message: `A leave policy for type "${leaveType}" at this scope already exists.`,
      userAction: "Edit the existing policy instead.",
      retryable: false,
      tenantSafe: true,
      objectRef: "OBJ-LEAVE-POLICY",
    });
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
