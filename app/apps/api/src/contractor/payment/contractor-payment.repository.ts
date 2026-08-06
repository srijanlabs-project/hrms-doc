import { Injectable } from "@nestjs/common";
import type { ContractorPayment } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ContractorPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<ContractorPayment, "id" | "tenantId" | "status" | "createdAt" | "paidAt">): Promise<ContractorPayment> {
    return this.prisma.withTenant(tenantId, (tx) => tx.contractorPayment.create({ data: { tenantId, ...data } }));
  }

  findForWorker(tenantId: string, externalWorkerId: string): Promise<ContractorPayment[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorPayment.findMany({ where: { tenantId, externalWorkerId }, orderBy: { createdAt: "desc" } }),
    );
  }

  findAll(tenantId: string): Promise<(ContractorPayment & { externalWorker: { id: string; fullName: string } })[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorPayment.findMany({
        where: { tenantId },
        include: { externalWorker: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<ContractorPayment | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.contractorPayment.findFirst({ where: { id, tenantId } }));
  }

  async markPaid(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.contractorPayment.updateMany({ where: { id, tenantId, status: "Pending" }, data: { status: "Paid", paidAt: new Date() } }),
    );
    return result.count;
  }
}
