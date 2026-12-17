import { Injectable } from "@nestjs/common";
import type { LeaveRequest, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type LeaveRequestWithEmployee = LeaveRequest & {
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeEmployee = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.LeaveRequestInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class LeaveRequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.LeaveRequestUncheckedCreateInput, "tenantId">,
  ): Promise<LeaveRequestWithEmployee> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.create({ data: { ...data, tenantId }, include: includeEmployee }),
    );
  }

  findById(tenantId: string, id: string): Promise<LeaveRequestWithEmployee | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.findFirst({ where: { id, tenantId, deletedAt: null }, include: includeEmployee }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<LeaveRequestWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.findMany({
        where: { tenantId, employeeId, deletedAt: null },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findForApprover(tenantId: string, approverId: string, status?: string): Promise<LeaveRequestWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.findMany({
        where: { tenantId, approverId, deletedAt: null, ...(status ? { status } : {}) },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  /**
   * "Leave calendar" + "Team leave planning" catalog gap closure — every
   * Approved request for a set of employees (a manager's direct reports)
   * that overlaps [from, to], used for both the team-wide calendar view and
   * overlap detection. Shared by both gaps since they're the same query.
   */
  findApprovedForEmployeesInRange(
    tenantId: string,
    employeeIds: string[],
    from: Date,
    to: Date,
  ): Promise<LeaveRequestWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.findMany({
        where: {
          tenantId,
          deletedAt: null,
          status: "Approved",
          employeeId: { in: employeeIds },
          startDate: { lte: to },
          endDate: { gte: from },
        },
        include: includeEmployee,
        orderBy: { startDate: "asc" },
      }),
    );
  }

  /**
   * Guarded atomic Pending -> decided transition. Returns the number of rows changed: 0 means another
   * decision (or a cancellation) already won the race, so the caller must NOT run any side effects.
   */
  async decide(
    tenantId: string,
    id: string,
    data: { status: string; decisionNote?: string; decidedByUserId: string },
  ): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.updateMany({
        where: { id, tenantId, status: "Pending" },
        data: { ...data, decidedAt: new Date() },
      }),
    );
    return result.count;
  }

  /**
   * Creates the request unless the employee already has a Pending/Approved request overlapping the
   * range (two half-days on the same date with different portions are allowed). Serialised per employee
   * with a transaction-scoped advisory lock so concurrent submissions cannot both pass the check.
   */
  createUnlessOverlapping(
    tenantId: string,
    data: Omit<Prisma.LeaveRequestUncheckedCreateInput, "tenantId">,
  ): Promise<LeaveRequestWithEmployee | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"leave:" + data.employeeId}))`;
      const start = data.startDate as Date;
      const end = data.endDate as Date;
      const candidates = await tx.leaveRequest.findMany({
        where: {
          tenantId,
          employeeId: data.employeeId,
          deletedAt: null,
          status: { in: ["Pending", "Approved"] },
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { startDate: true, endDate: true, halfDayPortion: true },
      });
      const sameSingleDay = start.getTime() === end.getTime();
      const clash = candidates.some((c) => {
        const bothHalf = !!c.halfDayPortion && !!data.halfDayPortion;
        const candidateSingleDay = c.startDate.getTime() === c.endDate.getTime();
        if (bothHalf && sameSingleDay && candidateSingleDay && c.halfDayPortion !== data.halfDayPortion) return false;
        return true;
      });
      if (clash) return null;
      return tx.leaveRequest.create({ data: { ...data, tenantId }, include: includeEmployee });
    });
  }

  /** Days of Pending requests that will draw on the balance once approved (LWP days excluded). */
  async sumPendingReservedByType(
    tenantId: string,
    employeeId: string,
    yearStart: Date,
    yearEnd: Date,
  ): Promise<Record<string, number>> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.findMany({
        where: { tenantId, employeeId, deletedAt: null, status: "Pending", startDate: { lte: yearEnd }, endDate: { gte: yearStart } },
        select: { leaveType: true, days: true, lwpDays: true },
      }),
    );
    const out: Record<string, number> = {};
    for (const r of rows) out[r.leaveType] = (out[r.leaveType] ?? 0) + Math.max(0, r.days - r.lwpDays);
    return out;
  }

  /** Keeps approverId in sync with an ApprovalInstance's current step — null for a Role-type step, where no single employee is "the" approver. */
  async updateApprover(tenantId: string, id: string, approverId: string | null): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.leaveRequest.updateMany({ where: { id, tenantId }, data: { approverId } }));
  }

  /** An ApprovalMatrixRule whose every step resolved to Skipped (e.g. SkipLevelManager with no skip-level manager) — the request shouldn't be stuck pending forever with no possible approver. */
  async finalizeAuto(tenantId: string, id: string, status: "Approved"): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.updateMany({ where: { id, tenantId }, data: { status, decidedAt: new Date() } }),
    );
  }

  async cancel(tenantId: string, id: string, employeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.updateMany({
        where: { id, tenantId, employeeId, status: "Pending" },
        data: { status: "Cancelled" },
      }),
    );
    return result.count;
  }

  /** Org-wide count for a given status — used by the Reports module (e.g. "Pending Approvals"). */
  countByStatus(tenantId: string, status: string): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) => tx.leaveRequest.count({ where: { tenantId, status } }));
  }

  /** Sums approved days per leave type, for requests overlapping [yearStart, yearEnd]. Used by LeaveBalanceService. */
  async sumApprovedDaysByType(
    tenantId: string,
    employeeId: string,
    yearStart: Date,
    yearEnd: Date,
  ): Promise<Record<string, number>> {
    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveRequest.groupBy({
        by: ["leaveType"],
        where: {
          tenantId,
          employeeId,
          status: "Approved",
          startDate: { lte: yearEnd },
          endDate: { gte: yearStart },
        },
        _sum: { days: true },
      }),
    );
    return Object.fromEntries(rows.map((r) => [r.leaveType, r._sum.days ?? 0]));
  }
}
