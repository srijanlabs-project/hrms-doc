import { Injectable } from "@nestjs/common";
import type { ContractorContract, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

const includeRefs = {
  externalWorker: { select: { id: true, fullName: true, status: true, category: true, vendor: { select: { id: true, name: true } } } },
  renewedBy: { select: { id: true } },
} satisfies Prisma.ContractorContractInclude;

export type ContractWithRefs = Prisma.ContractorContractGetPayload<{ include: typeof includeRefs }>;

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

  /** Every contract in the tenant (optionally one worker's), newest start first, with worker refs and whether a later renewal exists. */
  findAll(tenantId: string, externalWorkerId?: string): Promise<ContractWithRefs[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorContract.findMany({
        where: { tenantId, ...(externalWorkerId ? { externalWorkerId } : {}) },
        include: includeRefs,
        orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
        take: 1000,
      }),
    );
  }

  findByIdWithRefs(tenantId: string, id: string): Promise<ContractWithRefs | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.contractorContract.findFirst({ where: { id, tenantId }, include: includeRefs }));
  }

  async update(tenantId: string, id: string, data: { startDate?: Date; endDate?: Date }): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.contractorContract.updateMany({ where: { id, tenantId }, data }));
  }
}
