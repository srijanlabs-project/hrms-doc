import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { CandidateRepository } from "./candidate.repository";
import type { CreateTalentPoolTagDto } from "./dto/create-talent-pool-tag.dto";
import { TalentPoolRepository } from "./talent-pool.repository";

/**
 * "Talent pool" catalog gap closure — see TalentPoolTag's schema comment.
 * Adding/removing a tag never changes whether a candidate is "in the pool"
 * (that's still purely zero-applications, via CandidateRepository.findPool);
 * tags just make an already-pooled candidate searchable/categorizable.
 */
@Injectable()
export class TalentPoolService {
  constructor(
    private readonly repository: TalentPoolRepository,
    private readonly candidateRepository: CandidateRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async listTags(candidateId: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.getCandidateOrThrow(tenantId, candidateId);
    return this.repository.findForCandidate(tenantId, candidateId);
  }

  async addTag(candidateId: string, dto: CreateTalentPoolTagDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    await this.getCandidateOrThrow(tenantId, candidateId);
    return this.repository.create(tenantId, { candidateId, tag: dto.tag, addedByUserId: userId });
  }

  async removeTag(candidateId: string, tagId: string) {
    const { tenantId } = this.requireAuthenticated();
    const tag = await this.repository.findById(tenantId, tagId);
    if (!tag || tag.candidateId !== candidateId) {
      throw new NotFoundAppError("OBJ-TALENT-POOL-TAG", "Talent pool tag not found.");
    }
    await this.repository.delete(tenantId, tagId);
    return { removed: true };
  }

  private async getCandidateOrThrow(tenantId: string, candidateId: string) {
    const candidate = await this.candidateRepository.findById(tenantId, candidateId);
    if (!candidate) {
      throw new NotFoundAppError("OBJ-CANDIDATE", "Candidate not found.");
    }
    return candidate;
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
