import { Injectable } from "@nestjs/common";
import type { WorkerTypeCatalog } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateWorkerTypeDto } from "./dto/create-worker-type.dto";

/** "Employment category and worker type" catalog gap closure — data access only. */
@Injectable()
export class WorkerTypeRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<WorkerTypeCatalog[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workerTypeCatalog.findMany({ where: { tenantId, deletedAt: null }, orderBy: { createdAt: "asc" } }),
    );
  }

  create(tenantId: string, dto: CreateWorkerTypeDto): Promise<WorkerTypeCatalog> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workerTypeCatalog.create({
        data: { tenantId, code: dto.code, name: dto.name, isContingent: dto.isContingent ?? false },
      }),
    );
  }
}
