import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { WorkerRepository } from "../worker/worker.repository";
import { AgencyPlacementRepository } from "./agency-placement.repository";
import type { CreateAgencyPlacementDto } from "./dto/create-agency-placement.dto";
import { VendorRepository } from "./vendor.repository";

function stateConflict(message: string) {
  return new AppError({
    errorRef: "ERR-AGENCY-PLACEMENT-001",
    code: "AGENCY-PLACEMENT-001",
    category: "state-conflict",
    severity: "medium",
    httpStatus: 409,
    message,
    retryable: false,
    tenantSafe: true,
    objectRef: "OBJ-AGENCY-PLACEMENT",
  });
}

/**
 * "Agency management as a distinct entity" catalog gap closure, deepened —
 * Vendor.category="Agency" + commissionPercent was the entire mechanism
 * until now, with no placement tracking. This links a specific
 * ExternalWorker (already vendor-linked via ExternalWorker.vendorId) to the
 * Agency Vendor that placed them, capturing the fee for that one placement.
 */
@Injectable()
export class AgencyPlacementService {
  constructor(
    private readonly repository: AgencyPlacementRepository,
    private readonly vendorRepository: VendorRepository,
    private readonly workerRepository: WorkerRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateAgencyPlacementDto) {
    const { tenantId } = this.requireAuthenticated();

    const vendor = await this.vendorRepository.findById(tenantId, dto.vendorId);
    if (!vendor) {
      throw new NotFoundAppError("OBJ-VENDOR", "Vendor not found.");
    }
    if (vendor.category !== "Agency") {
      throw new ValidationAppError([{ field: "vendorId", code: "NOT_AGENCY", message: "Placements can only be recorded against a Vendor whose category is Agency." }]);
    }

    const worker = await this.workerRepository.findById(tenantId, dto.externalWorkerId);
    if (!worker) {
      throw new NotFoundAppError("OBJ-EXTERNAL-WORKER", "External worker not found.");
    }

    const existing = await this.repository.findByExternalWorkerId(tenantId, dto.externalWorkerId);
    if (existing) {
      throw stateConflict("This external worker already has an agency placement recorded.");
    }

    return this.repository.create(tenantId, {
      vendorId: dto.vendorId,
      externalWorkerId: dto.externalWorkerId,
      placementFee: dto.placementFee,
      placementDate: new Date(dto.placementDate),
    });
  }

  async listAll(vendorId?: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAll(tenantId, vendorId);
  }

  async end(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const placement = await this.repository.findById(tenantId, id);
    if (!placement) {
      throw new NotFoundAppError("OBJ-AGENCY-PLACEMENT", "Agency placement not found.");
    }
    if (placement.status === "Ended") {
      throw stateConflict("This agency placement has already ended.");
    }
    return this.repository.end(tenantId, id);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
