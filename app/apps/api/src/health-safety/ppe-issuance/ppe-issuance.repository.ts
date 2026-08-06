import { Injectable } from "@nestjs/common";
import type { Prisma, PpeIssuance } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type PpeIssuanceWithEmployee = PpeIssuance & {
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeEmployee = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.PpeIssuanceInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class PpeIssuanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.PpeIssuanceUncheckedCreateInput, "tenantId">,
  ): Promise<PpeIssuanceWithEmployee> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ppeIssuance.create({ data: { ...data, tenantId }, include: includeEmployee }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<PpeIssuanceWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ppeIssuance.findMany({ where: { tenantId, employeeId }, include: includeEmployee, orderBy: { issuedAt: "desc" } }),
    );
  }

  findAll(tenantId: string): Promise<PpeIssuanceWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ppeIssuance.findMany({ where: { tenantId }, include: includeEmployee, orderBy: { issuedAt: "desc" } }),
    );
  }

  markReturned(tenantId: string, id: string): Promise<PpeIssuance> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ppeIssuance.update({ where: { id }, data: { returnedAt: new Date(), condition: "Replaced" } }),
    );
  }
}
