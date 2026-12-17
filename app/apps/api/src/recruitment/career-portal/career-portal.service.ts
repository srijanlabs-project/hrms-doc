import { Injectable } from "@nestjs/common";
import { AuthRepository } from "../../auth/auth.repository";
import { NotFoundAppError } from "../../platform/errors/errors";
import { ApplicationRepository } from "../candidate/application.repository";
import { CandidateRepository } from "../candidate/candidate.repository";
import { RequisitionRepository } from "../requisition/requisition.repository";
import type { ApplyCareerPortalDto } from "./dto/apply-career-portal.dto";
import { toPublicStatus } from "./public-status";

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
    // An unknown organization looks exactly like one with no openings.
    if (!tenantId) return [];
    return this.requisitionRepository.findPublishedExternal(tenantId);
  }

  /**
   * Always answers with the same acknowledgement once the request is well-formed — a duplicate
   * application is not distinguishable from a fresh one, so the endpoint can't be used to learn
   * who has applied where. Unknown organization / unknown, closed or internal-only openings all
   * share one not-found answer.
   */
  async apply(dto: ApplyCareerPortalDto) {
    const email = dto.email.trim().toLowerCase();
    const tenantId = await this.resolveTenantId(dto.tenantCode);
    const requisition = tenantId ? await this.requisitionRepository.findById(tenantId, dto.requisitionId) : null;
    if (!tenantId || !requisition || requisition.status !== "Published" || requisition.isInternal) {
      throw new NotFoundAppError("OBJ-REQUISITION", "This opening is not currently accepting applications.");
    }

    let candidate = await this.candidateRepository.findByEmail(tenantId, email);
    if (!candidate) {
      candidate = await this.candidateRepository.create(tenantId, { fullName: dto.fullName, email, source: "Direct" });
    }

    try {
      await this.applicationRepository.create(tenantId, dto.requisitionId, candidate.id);
    } catch {
      // Most likely the (requisition, candidate) unique constraint: already applied. Same acknowledgement.
    }
    return { received: true };
  }

  /** "Candidate application-status self-service" gap closure — minimal status lookup, no account required. */
  async getStatus(tenantCode: string, email: string, requisitionId: string) {
    const notFound = () => new NotFoundAppError("OBJ-APPLICATION", "No application found for these details.");
    const tenantId = await this.resolveTenantId(tenantCode);
    if (!tenantId) throw notFound();
    const candidate = await this.candidateRepository.findByEmail(tenantId, email.trim().toLowerCase());
    if (!candidate) throw notFound();
    const applications = await this.applicationRepository.findForRequisition(tenantId, requisitionId);
    const application = applications.find((a) => a.candidateId === candidate.id);
    if (!application) throw notFound();
    return {
      stage: toPublicStatus(application.stage),
      appliedAt: application.createdAt,
    };
  }

  private async resolveTenantId(tenantCode: string): Promise<string | null> {
    const tenant = await this.authRepository.findTenantByCode(tenantCode);
    return tenant ? tenant.id : null;
  }
}
