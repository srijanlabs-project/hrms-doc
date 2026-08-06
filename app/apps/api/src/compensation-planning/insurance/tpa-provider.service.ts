import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { CreateTpaProviderDto } from "./dto/create-tpa-provider.dto";
import { TpaProviderRepository } from "./tpa-provider.repository";

/** "TPA integration/reference data" catalog gap closure — reference-data master only, no live claim-routing API integration. */
@Injectable()
export class TpaProviderService {
  constructor(
    private readonly repository: TpaProviderRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateTpaProviderDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, dto);
  }

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
