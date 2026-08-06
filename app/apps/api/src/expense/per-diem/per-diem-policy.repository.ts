import { Injectable } from "@nestjs/common";
import type { PerDiemPolicy, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type EmployeeScope = { gradeId: string | null; designationId: string | null; departmentId: string | null };

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class PerDiemPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Most-specific-wins resolution composed with `category`: Grade > Designation >
   * Department > Tenant, same convention as LeavePolicyRepository.findEffective. Every
   * existing tenant has only Tenant-scope rows today, so this resolves identically to
   * picking "the" policy for a category until a tenant adds a scoped override.
   *
   * "City-classification per-diem tables" catalog gap closure — cityTier composes as a
   * second dimension within each scope try: an exact cityTier match wins over the
   * tier-agnostic (cityTier: null) row at that same scope. Passing cityTier undefined
   * (every call site today) behaves exactly as before — only cityTier: null rows match.
   */
  async findEffective(tenantId: string, category: string, employee: EmployeeScope, cityTier?: string | null): Promise<PerDiemPolicy | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const tryScope = async (scope: string, scopeId: string | null) => {
        if (!scopeId) return null;
        if (cityTier) {
          const tiered = await tx.perDiemPolicy.findFirst({
            where: { tenantId, category, scope, scopeId, active: true, cityTier },
            orderBy: { createdAt: "desc" },
          });
          if (tiered) return tiered;
        }
        return tx.perDiemPolicy.findFirst({
          where: { tenantId, category, scope, scopeId, active: true, cityTier: null },
          orderBy: { createdAt: "desc" },
        });
      };

      const tenantScope = async () => {
        if (cityTier) {
          const tiered = await tx.perDiemPolicy.findFirst({
            where: { tenantId, category, scope: "Tenant", active: true, cityTier },
            orderBy: { createdAt: "desc" },
          });
          if (tiered) return tiered;
        }
        return tx.perDiemPolicy.findFirst({
          where: { tenantId, category, scope: "Tenant", active: true, cityTier: null },
          orderBy: { createdAt: "desc" },
        });
      };

      return (
        (await tryScope("Grade", employee.gradeId)) ??
        (await tryScope("Designation", employee.designationId)) ??
        (await tryScope("Department", employee.departmentId)) ??
        (await tenantScope())
      );
    });
  }

  create(tenantId: string, data: Omit<Prisma.PerDiemPolicyUncheckedCreateInput, "tenantId">): Promise<PerDiemPolicy> {
    return this.prisma.withTenant(tenantId, (tx) => tx.perDiemPolicy.create({ data: { ...data, tenantId } }));
  }

  findActive(tenantId: string): Promise<PerDiemPolicy[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.perDiemPolicy.findMany({ where: { tenantId, active: true }, orderBy: { category: "asc" } }),
    );
  }

  findAll(tenantId: string): Promise<PerDiemPolicy[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.perDiemPolicy.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }));
  }

  findById(tenantId: string, id: string): Promise<PerDiemPolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.perDiemPolicy.findFirst({ where: { id, tenantId } }));
  }
}
