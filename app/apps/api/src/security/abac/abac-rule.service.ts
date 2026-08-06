import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreateAbacRuleDto } from "./dto/create-abac-rule.dto";
import { AbacRuleRepository } from "./abac-rule.repository";

/**
 * "Security: lightweight ABAC rule layer" catalog gap closure — same
 * "deliberately additive and non-enforcing" convention as
 * PermissionDefinition/RoleDefinition (see RoleCatalogService's own
 * comment): a documented attribute-based condition catalog, NOT wired into
 * any guard yet. RolesGuard stays the real enforcement mechanism.
 */
@Injectable()
export class AbacRuleService {
  constructor(
    private readonly repository: AbacRuleRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateAbacRuleDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, { ...dto, effect: dto.effect ?? "Allow" });
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async remove(id: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.delete(tenantId, id);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
