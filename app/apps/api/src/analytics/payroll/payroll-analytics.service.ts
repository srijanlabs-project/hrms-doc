import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";

export interface PayrollMonthPoint {
  periodYear: number;
  periodMonth: number;
  totalGrossEarnings: number;
  totalNetPay: number;
  employeeCount: number;
}

export interface DepartmentPayrollCost {
  departmentId: string | null;
  departmentName: string;
  totalGrossEarnings: number;
  employeeCount: number;
}

/**
 * "Analytics: dedicated Payroll analytics dashboard" catalog gap closure —
 * cost-to-company trend and department-wise cost breakdown, live-computed
 * from existing PayrollRunResult rows across Approved/Closed runs (no new
 * schema, same live-computation discipline as WorkforceAnalyticsService).
 */
@Injectable()
export class PayrollAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async getCostTrend(monthsBack = 12): Promise<PayrollMonthPoint[]> {
    const { tenantId } = this.requireAuthenticated();
    const results = await this.prisma.withTenant(tenantId, (tx) =>
      tx.payrollRunResult.findMany({
        where: { tenantId, hasException: false, payrollRun: { status: { in: ["Approved", "Closed"] } } },
        select: { grossEarnings: true, netPay: true, payrollRun: { select: { periodYear: true, periodMonth: true } } },
      }),
    );

    const span = Math.min(Math.max(monthsBack, 1), 24);
    const buckets = new Map<string, PayrollMonthPoint>();
    for (const r of results) {
      const key = `${r.payrollRun.periodYear}-${r.payrollRun.periodMonth}`;
      const bucket = buckets.get(key) ?? {
        periodYear: r.payrollRun.periodYear,
        periodMonth: r.payrollRun.periodMonth,
        totalGrossEarnings: 0,
        totalNetPay: 0,
        employeeCount: 0,
      };
      bucket.totalGrossEarnings += r.grossEarnings ?? 0;
      bucket.totalNetPay += r.netPay ?? 0;
      bucket.employeeCount += 1;
      buckets.set(key, bucket);
    }

    return [...buckets.values()]
      .sort((a, b) => a.periodYear - b.periodYear || a.periodMonth - b.periodMonth)
      .slice(-span)
      .map((b) => ({
        ...b,
        totalGrossEarnings: Number(b.totalGrossEarnings.toFixed(2)),
        totalNetPay: Number(b.totalNetPay.toFixed(2)),
      }));
  }

  async getDepartmentCostBreakdown(): Promise<DepartmentPayrollCost[]> {
    const { tenantId } = this.requireAuthenticated();
    const latestRun = await this.prisma.withTenant(tenantId, (tx) =>
      tx.payrollRun.findFirst({
        where: { tenantId, status: { in: ["Approved", "Closed"] } },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
      }),
    );
    if (!latestRun) return [];

    const results = await this.prisma.withTenant(tenantId, (tx) =>
      tx.payrollRunResult.findMany({
        where: { tenantId, payrollRunId: latestRun.id, hasException: false },
        select: { grossEarnings: true, employee: { select: { department: { select: { id: true, name: true } } } } },
      }),
    );

    const buckets = new Map<string, DepartmentPayrollCost>();
    for (const r of results) {
      const key = r.employee.department?.id ?? "unassigned";
      const bucket = buckets.get(key) ?? {
        departmentId: r.employee.department?.id ?? null,
        departmentName: r.employee.department?.name ?? "Unassigned",
        totalGrossEarnings: 0,
        employeeCount: 0,
      };
      bucket.totalGrossEarnings += r.grossEarnings ?? 0;
      bucket.employeeCount += 1;
      buckets.set(key, bucket);
    }

    return [...buckets.values()]
      .map((b) => ({ ...b, totalGrossEarnings: Number(b.totalGrossEarnings.toFixed(2)) }))
      .sort((a, b) => b.totalGrossEarnings - a.totalGrossEarnings);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
