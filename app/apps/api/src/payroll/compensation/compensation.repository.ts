import { Injectable } from "@nestjs/common";
import type { EmployeeCompensation, EmployeeCompensationComponent, CtcComponentDefinition, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type CompensationWithEmployee = EmployeeCompensation & {
  employee: { id: string; legalName: string; employeeCode: string };
};

export type ComponentWithDefinition = EmployeeCompensationComponent & {
  componentDefinition: CtcComponentDefinition;
};

export type CompensationWithComponents = CompensationWithEmployee & {
  components: ComponentWithDefinition[];
};

const includeEmployee = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
} satisfies Prisma.EmployeeCompensationInclude;

const includeEmployeeAndComponents = {
  ...includeEmployee,
  components: { include: { componentDefinition: true } },
} satisfies Prisma.EmployeeCompensationInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CompensationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Current (effectiveTo: null) row per employee only — a history dump would show stale duplicates in list views. */
  findAll(tenantId: string): Promise<CompensationWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findMany({
        where: { tenantId, effectiveTo: null },
        include: includeEmployee,
        orderBy: { createdAt: "asc" },
      }),
    );
  }

  findCurrent(tenantId: string, employeeId: string): Promise<EmployeeCompensation | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findFirst({ where: { tenantId, employeeId, effectiveTo: null } }),
    );
  }

  /** What was in effect on a given date — for F&F/statutory recomputation against a past period, not "right now". */
  findEffectiveAsOf(tenantId: string, employeeId: string, asOf: Date): Promise<EmployeeCompensation | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findFirst({
        where: {
          tenantId,
          employeeId,
          effectiveFrom: { lte: asOf },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: asOf } }],
        },
        orderBy: { effectiveFrom: "desc" },
      }),
    );
  }

  findHistory(tenantId: string, employeeId: string): Promise<EmployeeCompensation[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findMany({ where: { tenantId, employeeId }, orderBy: { effectiveFrom: "desc" } }),
    );
  }

  /** Current row per employee only — callers building an employeeId -> compensation Map rely on exactly one row each. */
  findCurrentForEmployeeIds(tenantId: string, employeeIds: string[]): Promise<EmployeeCompensation[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findMany({
        where: { tenantId, employeeId: { in: employeeIds }, effectiveTo: null },
      }),
    );
  }

  /** Closes any currently-open compensation row for the employee, then creates the new one, in one transaction — same convention as RotationRepository.assign(). */
  async revise(
    tenantId: string,
    employeeId: string,
    data: { monthlyBasic: number; effectiveFrom: Date },
  ): Promise<CompensationWithEmployee> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dayBefore = new Date(data.effectiveFrom);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);

      await tx.employeeCompensation.updateMany({
        where: { tenantId, employeeId, effectiveTo: null },
        data: { effectiveTo: dayBefore },
      });

      return tx.employeeCompensation.create({
        data: { tenantId, employeeId, ...data },
        include: includeEmployee,
      });
    });
  }

  /**
   * Same close-then-create transaction as revise(), but also creates the
   * EmployeeCompensationComponent children for a real CTC structure. The
   * prior row's components are untouched — they belong to the now-closed
   * compensation version and remain as history.
   */
  async reviseWithComponents(
    tenantId: string,
    employeeId: string,
    data: {
      monthlyBasic: number;
      monthlyCtc: number;
      effectiveFrom: Date;
      components: { componentDefinitionId: string; amount: number }[];
    },
  ): Promise<CompensationWithComponents> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dayBefore = new Date(data.effectiveFrom);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);

      await tx.employeeCompensation.updateMany({
        where: { tenantId, employeeId, effectiveTo: null },
        data: { effectiveTo: dayBefore },
      });

      return tx.employeeCompensation.create({
        data: {
          tenantId,
          employeeId,
          monthlyBasic: data.monthlyBasic,
          monthlyCtc: data.monthlyCtc,
          effectiveFrom: data.effectiveFrom,
          components: {
            create: data.components.map((c) => ({
              tenantId,
              componentDefinitionId: c.componentDefinitionId,
              amount: c.amount,
            })),
          },
        },
        include: includeEmployeeAndComponents,
      });
    });
  }

  findCurrentWithComponents(tenantId: string, employeeId: string): Promise<CompensationWithComponents | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensation.findFirst({
        where: { tenantId, employeeId, effectiveTo: null },
        include: includeEmployeeAndComponents,
      }),
    ) as Promise<CompensationWithComponents | null>;
  }

  /** Batch component lookup for a payroll run — one query for every employee's current compensation row, grouped by compensationId by the caller. */
  findComponentsForCompensationIds(tenantId: string, compensationIds: string[]): Promise<ComponentWithDefinition[]> {
    if (compensationIds.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeCompensationComponent.findMany({
        where: { tenantId, compensationId: { in: compensationIds } },
        include: { componentDefinition: true },
      }),
    );
  }
}
