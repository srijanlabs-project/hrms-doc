import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../context/request-context.service";
import { AuthenticationAppError, ValidationAppError } from "../errors/errors";
import { SearchRepository } from "./search.repository";
import type { SearchResultRow } from "./search.types";

const HR_ROLES = ["org_admin", "hr_ops"];

/**
 * Open to any signed-in user (no @Roles), so results are limited to what a plain employee may see:
 * employee directory fields (name, code, designation, department), departments and published
 * announcements. Deleted employees never match; separated/archived/suspended/not-yet-active ones match for HR callers only.
 */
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
      this.repository.searchEmployees(tenantId, query, { includeNonActive: this.requestContext.roles.some((r) => HR_ROLES.includes(r)) }),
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
