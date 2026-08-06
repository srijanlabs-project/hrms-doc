import { Injectable } from "@nestjs/common";
import type { ExpensePolicy, ExpensePolicyCategoryCap, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type EmployeeScope = { gradeId: string | null; designationId: string | null; departmentId: string | null };

export type ExpensePolicyWithCaps = ExpensePolicy & { categoryCaps: ExpensePolicyCategoryCap[] };

const includeCaps = { categoryCaps: true } satisfies Prisma.ExpensePolicyInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ExpensePolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string): Promise<ExpensePolicyWithCaps[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expensePolicy.findMany({ where: { tenantId, deletedAt: null }, include: includeCaps, orderBy: { createdAt: "desc" } }),
    );
  }

  /**
   * Most-specific-wins resolution: Grade > Designation > Department > Tenant
   * — same convention as LeavePolicyRepository/PerDiemPolicyRepository.
   * Every existing tenant has no ExpensePolicy rows at all today, so this
   * returns null (no restriction) until a tenant explicitly configures one.
   */
  async findEffective(tenantId: string, employee: EmployeeScope): Promise<ExpensePolicyWithCaps | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const tryScope = (scope: string, scopeId: string | null) =>
        scopeId
          ? tx.expensePolicy.findFirst({
              where: { tenantId, scope, scopeId, deletedAt: null, status: "Active" },
              include: includeCaps,
              orderBy: { createdAt: "desc" },
            })
          : Promise.resolve(null);

      return (
        (await tryScope("Grade", employee.gradeId)) ??
        (await tryScope("Designation", employee.designationId)) ??
        (await tryScope("Department", employee.departmentId)) ??
        tx.expensePolicy.findFirst({
          where: { tenantId, scope: "Tenant", deletedAt: null, status: "Active" },
          include: includeCaps,
          orderBy: { createdAt: "desc" },
        })
      );
    });
  }

  create(
    tenantId: string,
    data: {
      scope: string;
      scopeId?: string;
      maxTravelClass?: string;
      maxHotelStarRating?: number;
      categoryCaps: { category: string; maxAmount: number }[];
    },
  ): Promise<ExpensePolicyWithCaps> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expensePolicy.create({
        data: {
          tenantId,
          scope: data.scope,
          scopeId: data.scopeId,
          maxTravelClass: data.maxTravelClass,
          maxHotelStarRating: data.maxHotelStarRating,
          categoryCaps: {
            create: data.categoryCaps.map((c) => ({ tenantId, category: c.category, maxAmount: c.maxAmount })),
          },
        },
        include: includeCaps,
      }),
    );
  }
}
