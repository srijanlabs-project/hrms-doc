import { Injectable } from "@nestjs/common";
import type { LeavePolicy } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateLeavePolicyDto } from "./dto/create-leave-policy.dto";

export type EmployeeScope = { gradeId: string | null; designationId: string | null; departmentId: string | null };

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class LeavePolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<LeavePolicy[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leavePolicy.findMany({ where: { tenantId, deletedAt: null }, orderBy: { leaveType: "asc" } }),
    );
  }

  /**
   * Deprecated fallback for the tenant-wide default policy only (e.g. system-provisioned
   * policies like Overtime's auto-created "Comp Off" type, where a per-employee grade
   * override wouldn't make sense). Real request-time resolution must use findEffective.
   */
  findByType(tenantId: string, leaveType: string): Promise<LeavePolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leavePolicy.findFirst({ where: { tenantId, leaveType, scope: "Tenant", deletedAt: null } }),
    );
  }

  /**
   * Most-specific-wins resolution: Grade > Designation > Department > Tenant — same
   * convention as WorkCalendarRepository.findEffectiveCalendarId. Every existing tenant
   * has only Tenant-scope rows today, so this resolves identically to the old flat
   * findByType lookup until a tenant explicitly adds a Grade/Designation/Department override.
   */
  async findEffective(tenantId: string, leaveType: string, employee: EmployeeScope): Promise<LeavePolicy | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const tryScope = (scope: string, scopeId: string | null) =>
        scopeId
          ? tx.leavePolicy.findFirst({
              where: { tenantId, leaveType, scope, scopeId, deletedAt: null, status: "Active" },
              orderBy: { createdAt: "desc" },
            })
          : Promise.resolve(null);

      return (
        (await tryScope("Grade", employee.gradeId)) ??
        (await tryScope("Designation", employee.designationId)) ??
        (await tryScope("Department", employee.departmentId)) ??
        tx.leavePolicy.findFirst({
          where: { tenantId, leaveType, scope: "Tenant", deletedAt: null, status: "Active" },
          orderBy: { createdAt: "desc" },
        })
      );
    });
  }

  /** Distinct leave types across every scope, for building a per-employee balance list without double-listing scope overrides as separate types. */
  async findDistinctLeaveTypes(tenantId: string): Promise<string[]> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.leavePolicy.findMany({
        where: { tenantId, deletedAt: null },
        distinct: ["leaveType"],
        select: { leaveType: true },
        orderBy: { leaveType: "asc" },
      }),
    );
    return rows.map((r) => r.leaveType);
  }

  create(tenantId: string, dto: CreateLeavePolicyDto): Promise<LeavePolicy> {
    const { asDraft, ...data } = dto;
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leavePolicy.create({ data: { tenantId, ...data, status: asDraft ? "Draft" : "Active" } }),
    );
  }

  findById(tenantId: string, id: string): Promise<LeavePolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.leavePolicy.findFirst({ where: { id, tenantId, deletedAt: null } }));
  }

  /** The current Active row (if any) at the same [leaveType, scope, scopeId] as the given draft — the row a publish supersedes. */
  findActiveAtSameScope(tenantId: string, draft: Pick<LeavePolicy, "leaveType" | "scope" | "scopeId">): Promise<LeavePolicy | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leavePolicy.findFirst({
        where: { tenantId, leaveType: draft.leaveType, scope: draft.scope, scopeId: draft.scopeId, status: "Active", deletedAt: null },
      }),
    );
  }

  async publish(tenantId: string, draftId: string, previousId: string | null, nextVersion: number): Promise<LeavePolicy> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      if (previousId) {
        await tx.leavePolicy.update({ where: { id: previousId }, data: { status: "Archived" } });
      }
      return tx.leavePolicy.update({ where: { id: draftId }, data: { status: "Active", version: nextVersion } });
    });
  }
}
