import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotFoundAppError } from "../../platform/errors/errors";
import { AppError } from "../../platform/errors/app-error";
import { ApplicationRepository } from "../candidate/application.repository";
import { CandidateRepository } from "../candidate/candidate.repository";
import { RequisitionRepository } from "../requisition/requisition.repository";
import type { ApplyCareerPortalDto } from "./dto/apply-career-portal.dto";

/**
 * "Candidate/career portal" + "candidate application-status self-service"
 * catalog gap closures — the only genuinely unauthenticated surface in
 * Recruitment. Every route resolves tenantId from a tenantCode in the
 * request itself (same pattern as AuthService.requestOtp), since there is
 * no session to read it from. Deliberately minimal: no resume upload
 * (resume parsing stays deferred, see schema.prisma's Candidate comment),
 * no account/password — a returning applicant is looked up by email.
 */
@Injectable()
export class CareerPortalService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly requisitionRepository: RequisitionRepository,
    private readonly candidateRepository: CandidateRepository,
    private readonly applicationRepository: ApplicationRepository,
  ) {}

  async listOpenPositions(tenantCode: string) {
    const tenantId = await this.resolveTenantId(tenantCode);
    return this.requisitionRepository.findPublished(tenantId);
  }

  async apply(dto: ApplyCareerPortalDto) {
    const tenantId = await this.resolveTenantId(dto.tenantCode);
    const requisition = await this.requisitionRepository.findById(tenantId, dto.requisitionId);
    if (!requisition || requisition.status !== "Published") {
      throw new NotFoundAppError("OBJ-REQUISITION", "This opening is not currently accepting applications.");
    }

    let candidate = await this.candidateRepository.findByEmail(tenantId, dto.email);
    if (!candidate) {
      candidate = await this.candidateRepository.create(tenantId, {
        fullName: dto.fullName,
        email: dto.email,
        source: "Direct",
      });
    }

    try {
      return await this.applicationRepository.create(tenantId, dto.requisitionId, candidate.id);
    } catch {
      throw new AppError({
        errorRef: "ERR-APPLICATION-002",
        code: "APPLICATION-002",
        category: "state-conflict",
        severity: "medium",
        httpStatus: 409,
        message: "You have already applied to this position.",
        retryable: false,
        tenantSafe: true,
        objectRef: "OBJ-APPLICATION",
      });
    }
  }

  /** "Candidate application-status self-service" gap closure — minimal status lookup, no account required. */
  async getStatus(tenantCode: string, email: string, requisitionId: string) {
    const tenantId = await this.resolveTenantId(tenantCode);
    const candidate = await this.candidateRepository.findByEmail(tenantId, email);
    if (!candidate) {
      throw new NotFoundAppError("OBJ-APPLICATION", "No application found for this email.");
    }
    const applications = await this.applicationRepository.findForRequisition(tenantId, requisitionId);
    const application = applications.find((a) => a.candidateId === candidate.id);
    if (!application) {
      throw new NotFoundAppError("OBJ-APPLICATION", "No application found for this email and position.");
    }
    return {
      stage: application.stage,
      appliedAt: application.createdAt,
      rejectionReason: application.rejectionReason,
    };
  }

  private async resolveTenantId(tenantCode: string): Promise<string> {
    const tenant = await this.authRepository.findTenantByCode(tenantCode);
    if (!tenant) {
      throw new NotFoundAppError("OBJ-TENANT", "Unknown organization.");
    }
    return tenant.id;
  }
}
