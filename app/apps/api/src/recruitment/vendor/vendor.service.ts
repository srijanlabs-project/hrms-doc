import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateVendorDto } from "./dto/create-vendor.dto";
import { VendorRepository } from "./vendor.repository";

/** External recruiter/agency management — sourcing attribution for Candidate.vendorId and commission tracking. */
@Injectable()
export class VendorService {
  constructor(
    private readonly repository: VendorRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId);
  }

  async listActive() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findActive(tenantId);
  }

  async create(dto: CreateVendorDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.create(tenantId, dto);
  }

  async deactivate(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const vendor = await this.repository.findById(tenantId, id);
    if (!vendor) {
      throw new NotFoundAppError("OBJ-RECRUITMENT-VENDOR", "Vendor not found.");
    }
    return this.repository.updateStatus(tenantId, id, "Inactive");
  }

  async reactivate(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const vendor = await this.repository.findById(tenantId, id);
    if (!vendor) {
      throw new NotFoundAppError("OBJ-RECRUITMENT-VENDOR", "Vendor not found.");
    }
    return this.repository.updateStatus(tenantId, id, "Active");
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
