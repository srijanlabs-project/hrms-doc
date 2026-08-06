import { Injectable } from "@nestjs/common";
import type { PriorEmploymentIncome } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class PriorEmploymentIncomeRepository {
  constructor(private readonly prisma: PrismaService) {}

  findForEmployeeAndFy(tenantId: string, employeeId: string, financialYear: string): Promise<PriorEmploymentIncome | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.priorEmploymentIncome.findFirst({ where: { tenantId, employeeId, financialYear } }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<PriorEmploymentIncome[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.priorEmploymentIncome.findMany({ where: { tenantId, employeeId }, orderBy: { financialYear: "desc" } }),
    );
  }

  upsert(
    tenantId: string,
    employeeId: string,
    data: { financialYear: string; priorEmployerName: string; grossSalary: number; tdsDeducted: number },
  ): Promise<PriorEmploymentIncome> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.priorEmploymentIncome.upsert({
        where: { tenantId_employeeId_financialYear: { tenantId, employeeId, financialYear: data.financialYear } },
        create: { tenantId, employeeId, ...data },
        update: data,
      }),
    );
  }
}
