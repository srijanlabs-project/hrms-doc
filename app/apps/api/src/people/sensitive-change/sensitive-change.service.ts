import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../platform/audit/audit.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, ForbiddenAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { violatesSegregationOfDuties } from "../../platform/security/segregation-of-duties";
import { IdentityFinanceRepository } from "../identity-finance/identity-finance.repository";
import { PersonalDetailRepository } from "../personal-detail/personal-detail.repository";
import { SensitiveChangeRepository } from "./sensitive-change.repository";

export type SensitiveChangeTarget = "TaxProfile" | "PersonalDetail";

/** Whitelist of what a staged request may carry per target — never trust stored JSON blindly when applying it. */
const ALLOWED_FIELDS: Record<SensitiveChangeTarget, readonly string[]> = {
  TaxProfile: ["panNumber", "taxResidencyCountry"],
  PersonalDetail: ["currentState"],
};

/** Pure: pick only the whitelisted keys for a target out of an arbitrary object. */
export function pickAllowedFields(target: SensitiveChangeTarget, source: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ALLOWED_FIELDS[target]) {
    const value = source[key];
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

/** Pure: has the employee actually proposed a different value (case/whitespace-insensitive)? Unchanged fields need no approval. */
export function differsFromCurrent(proposed: string | undefined, current: string | null | undefined): boolean {
  if (proposed === undefined) return false;
  return proposed.trim().toLowerCase() !== (current ?? "").trim().toLowerCase();
}

/**
 * Maker-checker for employee edits to payroll-driving fields: PAN and tax
 * residency (tax profile) and current state (selects PT/LWF slabs). The
 * employee's change is staged as a Pending request; a *different* HR user
 * approving it applies it. HR editing directly never creates a request.
 */
@Injectable()
export class SensitiveChangeService {
  constructor(
    private readonly repository: SensitiveChangeRepository,
    private readonly identityFinanceRepository: IdentityFinanceRepository,
    private readonly personalDetailRepository: PersonalDetailRepository,
    private readonly requestContext: RequestContextService,
    private readonly audit: AuditService,
  ) {}

  /** Stages a request for an employee-initiated change. `proposed` must already be limited to the fields that really differ. */
  async stage(tenantId: string, employeeId: string, requestedByUserId: string, target: SensitiveChangeTarget, proposed: Record<string, string>) {
    const request = await this.repository.create(tenantId, {
      employeeId,
      target,
      proposedChanges: proposed as Prisma.InputJsonValue,
      requestedByUserId,
    });
    return { changeRequestId: request.id, status: request.status, fields: Object.keys(proposed) };
  }

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  listPending() {
    return this.repository.findPending(this.requireAuthenticated().tenantId);
  }

  async decide(id: string, decision: "Approved" | "Rejected", note?: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const request = await this.repository.findById(tenantId, id);
    if (!request) {
      throw new NotFoundAppError("OBJ-SENSITIVE-CHANGE-REQUEST", "Change request not found.");
    }
    if (request.status !== "Pending") {
      throw new ValidationAppError([{ field: "id", code: "NOT_PENDING", message: `This request is already ${request.status.toLowerCase()}.` }]);
    }
    if (violatesSegregationOfDuties(request.requestedByUserId, userId)) {
      throw new ForbiddenAppError(this.requestContext.correlationId);
    }
    const target = request.target as SensitiveChangeTarget;
    if (!(target in ALLOWED_FIELDS)) {
      throw new ValidationAppError([{ field: "target", code: "UNKNOWN_TARGET", message: "Unsupported change request." }]);
    }

    const flipped = await this.repository.decide(tenantId, id, { status: decision, decidedByUserId: userId, decisionNote: note });
    if (flipped === 0) {
      throw new ValidationAppError([{ field: "id", code: "NOT_PENDING", message: "This request was already decided." }]);
    }
    if (decision === "Approved") {
      const changes = pickAllowedFields(target, (request.proposedChanges ?? {}) as Record<string, unknown>);
      if (target === "TaxProfile") {
        await this.identityFinanceRepository.upsertTaxProfile(tenantId, request.employeeId, changes);
      } else {
        await this.personalDetailRepository.upsert(tenantId, request.employeeId, changes);
      }
    }
    await this.audit.record({
      entityType: "SensitiveFieldChangeRequest",
      entityId: id,
      action: decision === "Approved" ? "ChangeApproved" : "ChangeRejected",
      after: { target, employeeId: request.employeeId, fields: Object.keys(request.proposedChanges as object) },
    });
    return { id, status: decision };
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
