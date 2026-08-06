import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { ScreeningChecklistRepository } from "./screening-checklist.repository";

/**
 * "Recruitment screening" catalog gap closure — a real checklist replacing
 * the bare Application.stage="Screening" enum value. Independent of
 * BackgroundCheck (still an admin-set flag pending a real vendor).
 */
@Injectable()
export class ScreeningChecklistService {
  constructor(
    private readonly repository: ScreeningChecklistRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async listForApplication(applicationId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForApplication(tenantId, applicationId);
  }

  async addItem(applicationId: string, label: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, applicationId, label);
  }

  async completeItem(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    const item = await this.repository.findById(tenantId, id);
    if (!item) {
      throw new NotFoundAppError("OBJ-SCREENING-ITEM", "Screening checklist item not found.");
    }
    return this.repository.complete(tenantId, id, userId);
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
