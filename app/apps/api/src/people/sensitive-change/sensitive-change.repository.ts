import { Injectable } from "@nestjs/common";
import type { Prisma, SensitiveFieldChangeRequest } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class SensitiveChangeRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: { employeeId: string; target: string; proposedChanges: Prisma.InputJsonValue; requestedByUserId: string },
  ): Promise<SensitiveFieldChangeRequest> {
    return this.prisma.withTenant(tenantId, (tx) => tx.sensitiveFieldChangeRequest.create({ data: { tenantId, ...data } }));
  }

  findPending(tenantId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.sensitiveFieldChangeRequest.findMany({
        where: { tenantId, status: "Pending" },
        include: { employee: { select: { id: true, legalName: true, employeeCode: true } } },
        orderBy: { createdAt: "asc" },
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<SensitiveFieldChangeRequest | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.sensitiveFieldChangeRequest.findFirst({ where: { id, tenantId } }));
  }

  /** Only flips a still-Pending row, so two concurrent approvals cannot both apply the change; returns rows changed. */
  async decide(tenantId: string, id: string, data: { status: string; decidedByUserId: string; decisionNote?: string }): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.sensitiveFieldChangeRequest.updateMany({ where: { id, tenantId, status: "Pending" }, data: { ...data, decidedAt: new Date() } }),
    );
    return result.count;
  }
}
