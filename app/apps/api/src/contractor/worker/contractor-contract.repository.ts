import { Injectable } from "@nestjs/common";
import type { ContractorContract, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ContractorContractRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.ContractorContractUncheckedCreateInput, "tenantId">): Promise<ContractorContract> {
    return this.prisma.withTenant(tenantId, (tx) => tx.contractorContract.create({ data: { ...data, tenantId } }));
  }

  findForWorker(tenantId: string, externalWorkerId: string): Promise<ContractorContract[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorContract.findMany({ where: { tenantId, externalWorkerId }, orderBy: { renewalNumber: "desc" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<ContractorContract | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.contractorContract.findFirst({ where: { id, tenantId } }));
  }

  /** The most recent contract row for a worker (highest renewalNumber), used to resolve previousContractId and the next renewalNumber. */
  findLatestForWorker(tenantId: string, externalWorkerId: string): Promise<ContractorContract | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorContract.findFirst({ where: { tenantId, externalWorkerId }, orderBy: { renewalNumber: "desc" } }),
    );
  }
}
