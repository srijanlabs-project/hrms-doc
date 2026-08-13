import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../context/request-context.service";
import { AuthenticationAppError, ValidationAppError } from "../errors/errors";
import { SearchRepository } from "./search.repository";
import type { SearchResultRow } from "./search.types";

@Injectable()
export class SearchService {
  constructor(
    private readonly repository: SearchRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async search(query: string | undefined): Promise<SearchResultRow[]> {
    const { tenantId } = this.requireAuthenticated();
    if (!query || query.trim().length < 2) {
      throw new ValidationAppError([{ field: "q", code: "TOO_SHORT", message: "Search query must be at least 2 characters." }]);
    }

    const [employees, departments, announcements] = await Promise.all([
      this.repository.searchEmployees(tenantId, query),
      this.repository.searchDepartments(tenantId, query),
      this.repository.searchAnnouncements(tenantId, query),
    ]);

    return [...employees, ...departments, ...announcements];
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
