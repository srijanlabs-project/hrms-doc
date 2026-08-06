import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreateReleaseRecordDto } from "./dto/create-release-record.dto";
import { ReleaseRecordRepository } from "./release-record.repository";

/** "DevOps: Release management" catalog gap closure — an admin-logged deploy ledger, no CI/CD pipeline integration. */
@Injectable()
export class ReleaseRecordService {
  constructor(
    private readonly repository: ReleaseRecordRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateReleaseRecordDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    return this.repository.create(tenantId, {
      version: dto.version,
      environment: dto.environment,
      notes: dto.notes,
      deployedByUserId: userId,
    });
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async markRolledBack(id: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.updateStatus(tenantId, id, "RolledBack");
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
