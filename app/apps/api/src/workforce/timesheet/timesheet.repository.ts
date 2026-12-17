import { Injectable } from "@nestjs/common";
import type { Prisma, TimesheetEntry } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type TimesheetEntryWithEmployee = TimesheetEntry & {
  employee: { id: string; legalName: string; employeeCode: string };
};

const includeEmployee = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.TimesheetEntryInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class TimesheetRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.TimesheetEntryUncheckedCreateInput, "tenantId">,
  ): Promise<TimesheetEntryWithEmployee> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.create({ data: { ...data, tenantId }, include: includeEmployee }),
    );
  }

  /**
   * Insert guarded by a per-employee/day cap on the combined hours of live (Submitted/Approved) entries.
   * Serialised by a transaction-scoped advisory lock so parallel submissions cannot each pass the check.
   */
  createWithinDailyCap(
    tenantId: string,
    data: Omit<Prisma.TimesheetEntryUncheckedCreateInput, "tenantId">,
    dailyCap: number,
  ): Promise<{ ok: true; entry: TimesheetEntryWithEmployee } | { ok: false; alreadyLogged: number }> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const day = (data.date as Date).toISOString().slice(0, 10);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`timesheet:${data.employeeId}:${day}`}))`;
      const logged = await tx.timesheetEntry.aggregate({
        where: { tenantId, employeeId: data.employeeId, date: data.date, status: { in: ["Submitted", "Approved"] } },
        _sum: { hours: true },
      });
      const alreadyLogged = logged._sum.hours ?? 0;
      if (alreadyLogged + (data.hours as number) > dailyCap) return { ok: false as const, alreadyLogged };
      const entry = await tx.timesheetEntry.create({ data: { ...data, tenantId }, include: includeEmployee });
      return { ok: true as const, entry };
    });
  }

  findById(tenantId: string, id: string): Promise<TimesheetEntryWithEmployee | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.findFirst({ where: { id, tenantId }, include: includeEmployee }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<TimesheetEntryWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.findMany({ where: { tenantId, employeeId }, include: includeEmployee, orderBy: { date: "desc" } }),
    );
  }

  findForApprover(tenantId: string, approverId: string): Promise<TimesheetEntryWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.findMany({
        where: { tenantId, approverId },
        include: includeEmployee,
        orderBy: { date: "desc" },
      }),
    );
  }

  findAll(tenantId: string): Promise<TimesheetEntryWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.findMany({ where: { tenantId }, include: includeEmployee, orderBy: { date: "desc" } }),
    );
  }

  async decide(
    tenantId: string,
    id: string,
    data: { status: string; decisionNote?: string; decidedByUserId: string },
  ): Promise<number> {
    // Guarded Submitted -> decided transition; 0 rows = another decision/withdrawal already won.
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.updateMany({ where: { id, tenantId, status: "Submitted" }, data: { ...data, decidedAt: new Date() } }),
    );
    return result.count;
  }

  async cancel(tenantId: string, id: string, employeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.updateMany({
        where: { id, tenantId, employeeId, status: "Submitted" },
        data: { status: "Draft" },
      }),
    );
    return result.count;
  }

  /** Draft (withdrawn or rejected-then-edited) -> Submitted again, re-pointed at the current approver. */
  async resubmit(tenantId: string, id: string, employeeId: string, approverId: string | undefined): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.updateMany({
        where: { id, tenantId, employeeId, status: "Draft" },
        data: { status: "Submitted", approverId: approverId ?? null, decisionNote: null, decidedByUserId: null },
      }),
    );
    return result.count;
  }
}
