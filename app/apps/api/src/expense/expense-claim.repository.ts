import { Injectable } from "@nestjs/common";
import type { ExpenseClaim, Prisma } from "@prisma/client";
import { PrismaService } from "../platform/prisma/prisma.service";

export type ExpenseClaimWithEmployee = ExpenseClaim & {
  employee: { id: string; legalName: string; employeeCode: string };
  receiptFile: { id: string; originalName: string; mimeType: string } | null;
};

const includeEmployee = {
  employee: { select: { id: true, legalName: true, employeeCode: true } },
  receiptFile: { select: { id: true, originalName: true, mimeType: true } },
} satisfies Prisma.ExpenseClaimInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ExpenseClaimRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    data: Omit<Prisma.ExpenseClaimUncheckedCreateInput, "tenantId">,
  ): Promise<ExpenseClaimWithEmployee> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.create({ data: { ...data, tenantId }, include: includeEmployee }),
    );
  }

  findById(tenantId: string, id: string): Promise<ExpenseClaimWithEmployee | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findFirst({ where: { id, tenantId, deletedAt: null }, include: includeEmployee }),
    );
  }

  findForEmployee(tenantId: string, employeeId: string): Promise<ExpenseClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findMany({
        where: { tenantId, employeeId, deletedAt: null },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  /** Tenant-wide, for org_admin/hr_ops — a claim's approver may not be the only one who can act on it. */
  findAll(tenantId: string): Promise<ExpenseClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findMany({
        where: { tenantId, deletedAt: null },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findForApprover(tenantId: string, approverId: string): Promise<ExpenseClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findMany({
        where: { tenantId, approverId, deletedAt: null },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  /** Guarded atomic Pending -> decided transition; returns rows changed (0 = lost the race, run no side effects). */
  async decide(
    tenantId: string,
    id: string,
    data: { status: string; decisionNote?: string; decidedByUserId: string },
  ): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.updateMany({
        where: { id, tenantId, status: "Pending" },
        data: { ...data, decidedAt: new Date() },
      }),
    );
    return result.count;
  }

  /** A live (non-cancelled/rejected) claim already using this receipt file. */
  findByReceiptFile(tenantId: string, receiptFileId: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findFirst({
        where: { tenantId, receiptFileId, deletedAt: null, status: { notIn: ["Cancelled", "Rejected"] } },
        select: { id: true },
      }),
    );
  }

  /** Exact-duplicate probe: same employee, date, amount and category on a live claim. */
  findDuplicate(tenantId: string, employeeId: string, expenseDate: Date, amount: number, category: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findFirst({
        where: { tenantId, employeeId, expenseDate, amount, category, deletedAt: null, status: { notIn: ["Cancelled", "Rejected"] } },
        select: { id: true },
      }),
    );
  }

  findTravelRequestForClaim(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.travelRequest.findFirst({
        where: { id, tenantId, deletedAt: null },
        select: { id: true, employeeId: true, status: true, startDate: true, endDate: true },
      }),
    );
  }

  /** Keeps approverId in sync with an ApprovalInstance's current step — null for a Role-type step, where no single employee is "the" approver. */
  async updateApprover(tenantId: string, id: string, approverId: string | null): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.expenseClaim.updateMany({ where: { id, tenantId }, data: { approverId } }));
  }

  /** An ApprovalMatrixRule whose every step resolved to Skipped — the claim shouldn't be stuck pending forever with no possible approver. */
  async finalizeAuto(tenantId: string, id: string, status: "Approved"): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.updateMany({ where: { id, tenantId }, data: { status, decidedAt: new Date() } }),
    );
  }

  async cancel(tenantId: string, id: string, employeeId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.updateMany({
        where: { id, tenantId, employeeId, status: "Pending" },
        data: { status: "Cancelled" },
      }),
    );
    return result.count;
  }

  /** "Policy-violation audit workbench" catalog gap closure. */
  findViolations(tenantId: string): Promise<ExpenseClaimWithEmployee[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.findMany({
        where: { tenantId, deletedAt: null, policyViolation: { not: null } },
        include: includeEmployee,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async acknowledgeViolation(tenantId: string, id: string, userId: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.updateMany({
        where: { id, tenantId, policyViolation: { not: null } },
        data: { violationAcknowledgedAt: new Date(), violationAcknowledgedByUserId: userId },
      }),
    );
    return result.count;
  }

  async markPaid(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.expenseClaim.updateMany({
        where: { id, tenantId, status: "Approved" },
        data: { status: "Paid", paidAt: new Date() },
      }),
    );
    return result.count;
  }
}
