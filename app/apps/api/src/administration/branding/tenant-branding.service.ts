import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { UpdateTenantBrandingDto } from "./dto/update-tenant-branding.dto";
import { TenantBrandingRepository } from "./tenant-branding.repository";

/**
 * "Administration: Tenant branding" catalog gap closure — platform-level app
 * shell theming (logo/favicon/primary color), distinct from Company.logoUrl
 * (see schema.prisma's TenantBranding comment). Nullable single row per
 * tenant; get() returns null defaults (no theme override) until set.
 */
@Injectable()
export class TenantBrandingService {
  constructor(
    private readonly repository: TenantBrandingRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async get() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.find(tenantId);
  }

  async update(dto: UpdateTenantBrandingDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.upsert(tenantId, dto);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
