import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";
import type { SetMileageRateDto } from "./dto/set-mileage-rate.dto";
import { MileageRateRepository } from "./mileage-rate.repository";

/** "Mileage/fuel rules & GST input-credit tracking" catalog gap closure — admin-configured Rs/km rate by vehicle type. */
@Injectable()
export class MileageRateService {
  constructor(
    private readonly repository: MileageRateRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findActive(tenantId);
  }

  async set(dto: SetMileageRateDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.upsert(tenantId, dto.vehicleType, dto.ratePerKm);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
