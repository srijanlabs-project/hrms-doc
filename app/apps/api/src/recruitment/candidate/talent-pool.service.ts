import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CandidateRepository } from "./candidate.repository";
import type { CreateTalentPoolTagDto } from "./dto/create-talent-pool-tag.dto";
import { TalentPoolRepository } from "./talent-pool.repository";
import { buildTagCounts, candidateTagSet, matchesTag, normalizeTag } from "./talent-pool-tags";

const MAX_TAGS_PER_CANDIDATE = 20;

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

  /** The talent pool with managed tags, optionally narrowed to one tag (case-insensitive; matches intake tags too). */
  async listPool(tag?: string) {
    const { tenantId } = this.requireAuthenticated();
    const pool = await this.repository.findPoolWithTags(tenantId);
    return pool.filter((candidate) => matchesTag(candidate, tag));
  }

  /** Tag chips for the pool page: every tag in use across the whole pool with its candidate count. */
  async listPoolTags() {
    const { tenantId } = this.requireAuthenticated();
    return buildTagCounts(await this.repository.findPoolWithTags(tenantId));
  }

  async addTag(candidateId: string, dto: CreateTalentPoolTagDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const candidate = await this.getCandidateOrThrow(tenantId, candidateId);
    const tag = dto.tag.trim().replace(/\s+/g, " ");
    if (!tag) {
      throw new ValidationAppError([{ field: "tag", code: "REQUIRED", message: "Enter a tag." }]);
    }
    const existing = await this.repository.findForCandidate(tenantId, candidateId);
    const have = candidateTagSet({ tags: candidate.tags, poolTags: existing });
    if (have.has(normalizeTag(tag))) {
      throw new ValidationAppError([{ field: "tag", code: "DUPLICATE", message: `This candidate already has the tag "${tag}".` }]);
    }
    if (existing.length >= MAX_TAGS_PER_CANDIDATE) {
      throw new ValidationAppError([{ field: "tag", code: "TOO_MANY", message: `A candidate can have at most ${MAX_TAGS_PER_CANDIDATE} pool tags.` }]);
    }
    return this.repository.create(tenantId, { candidateId, tag, addedByUserId: userId });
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
