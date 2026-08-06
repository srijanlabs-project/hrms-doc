import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AppError } from "../../platform/errors/app-error";
import { TenantBoundaryError } from "../../platform/errors/errors";
import { CreateWorkerTypeDto } from "./dto/create-worker-type.dto";
import { WorkerTypeRepository } from "./worker-type.repository";

/**
 * "Employment category and worker type" catalog gap closure — an optional
 * richer classification alongside Employee.workerType's plain string (left
 * untouched for back-compat).
 */
@Injectable()
export class WorkerTypeService {
  constructor(
    private readonly repository: WorkerTypeRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async list() {
    return this.repository.findAll(this.requireTenantId());
  }

  async create(dto: CreateWorkerTypeDto) {
    const tenantId = this.requireTenantId();
    try {
      return await this.repository.create(tenantId, dto);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AppError({
          errorRef: "ERR-ORG-009",
          code: "ORG-009",
          category: "state-conflict",
          severity: "medium",
          httpStatus: 409,
          message: `A worker type with code "${dto.code}" already exists.`,
          userAction: "Use a different code, or edit the existing worker type.",
          retryable: false,
          tenantSafe: true,
          objectRef: "OBJ-WORKER-TYPE",
        });
      }
      throw err;
    }
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new TenantBoundaryError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
