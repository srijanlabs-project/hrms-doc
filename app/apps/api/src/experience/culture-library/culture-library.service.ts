import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateCultureLibraryItemDto } from "./dto/create-culture-library-item.dto";
import { CultureLibraryRepository } from "./culture-library.repository";

/** "Culture library" catalog gap closure — curated values/stories/photos, distinct from the free-form Social Feed. */
@Injectable()
export class CultureLibraryService {
  constructor(
    private readonly repository: CultureLibraryRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateCultureLibraryItemDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    return this.repository.create(tenantId, {
      title: dto.title,
      category: dto.category,
      body: dto.body,
      fileId: dto.fileId,
      publishedByUserId: userId,
    });
  }

  async list(category?: string) {
    const { tenantId } = this.requireAuthenticated();
    return category ? this.repository.findByCategory(tenantId, category) : this.repository.findAll(tenantId);
  }

  async remove(id: string) {
    const { tenantId } = this.requireAuthenticated();
    try {
      await this.repository.delete(tenantId, id);
    } catch {
      throw new NotFoundAppError("OBJ-CULTURE-LIBRARY-ITEM", "Culture library item not found.");
    }
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
