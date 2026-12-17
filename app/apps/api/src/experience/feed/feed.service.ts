import { Injectable } from "@nestjs/common";
import { assertFileUploadedByCaller } from "../../common/files/file-ownership";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { NotFoundAppError } from "../../platform/errors/errors";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateCommentDto } from "./dto/create-comment.dto";
import type { CreatePostDto } from "./dto/create-post.dto";
import { FeedRepository } from "./feed.repository";

/**
 * Wave 4 W4·E15 gap closure ("social feed") — company/community feed. A post
 * may carry one media attachment (image/file) via the existing File Storage
 * engine — no in-app moderation queue or upload-time content scanning (none
 * exists in this build for any upload path).
 */
@Injectable()
export class FeedService {
  constructor(
    private readonly repository: FeedRepository,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly prisma: PrismaService,
  ) {}

  async createPost(dto: CreatePostDto) {
    const { tenantId, userId, employee } = await this.currentEmployee.resolve();
    // The attachment must be the author's own upload (HR exempt) — otherwise anyone could publish
    // someone else's private file by id.
    await assertFileUploadedByCaller(this.prisma, { tenantId, userId, fileId: dto.fileId, field: "fileId" });
    return this.repository.createPost(tenantId, {
      employeeId: employee.id,
      body: dto.body,
      communityId: dto.communityId,
      fileId: dto.fileId,
    });
  }

  /** Each post carries `likedByMe` so the heart state survives reloads and devices (no client-side bookkeeping). */
  async listFeed(communityId?: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const posts = await this.repository.findFeed(tenantId, communityId);
    const liked = await this.repository.findLikedPostIds(tenantId, employee.id, posts.map((p) => p.id));
    return posts.map((p) => ({ ...p, likedByMe: liked.has(p.id) }));
  }

  async comment(postId: string, dto: CreateCommentDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    await this.findPostOrThrow(tenantId, postId);
    return this.repository.createComment(tenantId, { postId, employeeId: employee.id, body: dto.body });
  }

  async toggleLike(postId: string) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    await this.findPostOrThrow(tenantId, postId);
    const existing = await this.repository.findLike(tenantId, postId, employee.id);
    if (existing) {
      await this.repository.unlike(tenantId, postId, employee.id);
      return { liked: false };
    }
    await this.repository.like(tenantId, postId, employee.id);
    return { liked: true };
  }

  private async findPostOrThrow(tenantId: string, id: string) {
    const post = await this.repository.findPostById(tenantId, id);
    if (!post) {
      throw new NotFoundAppError("OBJ-FEED-POST", "Post not found.");
    }
    return post;
  }
}
