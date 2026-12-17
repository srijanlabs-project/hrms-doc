import { Injectable } from "@nestjs/common";
import type { ApprovalMatrixRule, ApprovalMatrixStep } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";

export type RuleUpdate = {
  matchScope?: string;
  matchScopeId?: string | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  status?: string;
  steps?: { stepOrder: number; stepType: string; roleName?: string | null }[];
};

export type EmployeeScope = { gradeId: string | null; designationId: string | null };
export type RuleWithSteps = ApprovalMatrixRule & { steps: ApprovalMatrixStep[] };

const includeSteps = { steps: { orderBy: { stepOrder: "asc" as const } } };

function amountMatches(rule: ApprovalMatrixRule, amount?: number): boolean {
  if (rule.minAmount == null && rule.maxAmount == null) return true;
  if (amount == null) return false;
  if (rule.minAmount != null && amount < rule.minAmount) return false;
  if (rule.maxAmount != null && amount >= rule.maxAmount) return false;
  return true;
}

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ApprovalMatrixRuleRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(tenantId: string): Promise<RuleWithSteps[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalMatrixRule.findMany({
        where: { tenantId, deletedAt: null },
        include: includeSteps,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<RuleWithSteps | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalMatrixRule.findFirst({ where: { id, tenantId, deletedAt: null }, include: includeSteps }),
    );
  }

  create(tenantId: string, dto: CreateApprovalMatrixRuleDto): Promise<RuleWithSteps> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalMatrixRule.create({
        data: {
          tenantId,
          workflowType: dto.workflowType,
          matchScope: dto.matchScope ?? "Tenant",
          matchScopeId: dto.matchScope && dto.matchScope !== "Tenant" ? dto.matchScopeId : null,
          minAmount: dto.minAmount,
          maxAmount: dto.maxAmount,
          steps: {
            create: dto.steps.map((step) => ({
              tenantId,
              stepOrder: step.stepOrder,
              stepType: step.stepType,
              roleName: step.stepType === "Role" ? step.roleName : null,
            })),
          },
        },
        include: includeSteps,
      }),
    );
  }

  /** Requests currently mid-approval on this rule — editing its steps or deleting it under them would strand them. */
  countPendingInstances(tenantId: string, ruleId: string): Promise<number> {
    return this.prisma.withTenant(tenantId, (tx) => tx.approvalInstance.count({ where: { tenantId, ruleId, status: "Pending" } }));
  }

  /** Updates the rule and, when `steps` is given, replaces its step list — atomically. */
  update(tenantId: string, id: string, data: RuleUpdate): Promise<RuleWithSteps> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const { steps, ...fields } = data;
      await tx.approvalMatrixRule.updateMany({ where: { id, tenantId, deletedAt: null }, data: fields });
      if (steps) {
        await tx.approvalMatrixStep.deleteMany({ where: { tenantId, ruleId: id } });
        await tx.approvalMatrixStep.createMany({
          data: steps.map((s) => ({ tenantId, ruleId: id, stepOrder: s.stepOrder, stepType: s.stepType, roleName: s.stepType === "Role" ? s.roleName : null })),
        });
      }
      return tx.approvalMatrixRule.findFirstOrThrow({ where: { id, tenantId }, include: includeSteps });
    });
  }

  /** Soft delete + archive: the row stays so historical approval instances keep their rule reference. */
  async softDelete(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalMatrixRule.updateMany({ where: { id, tenantId, deletedAt: null }, data: { deletedAt: new Date(), status: "Archived" } }),
    );
  }

  /**
   * Most-specific-wins: Grade > Designation > Tenant, same convention as
   * LeavePolicy/PerDiemPolicy — composed with an amount-band filter (in JS,
   * since Postgres can't cleanly express "half-open range or unbounded" as a
   * single indexable comparison across a small candidate set per tenant).
   * Returns null when nothing matches — the tenant's default, unconfigured state.
   */
  async findEffective(
    tenantId: string,
    workflowType: string,
    employee: EmployeeScope,
    amount?: number,
  ): Promise<RuleWithSteps | null> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const tryScope = async (scope: string, scopeId: string | null) => {
        if (!scopeId) return null;
        const candidates = await tx.approvalMatrixRule.findMany({
          where: { tenantId, workflowType, matchScope: scope, matchScopeId: scopeId, status: "Active", deletedAt: null },
          include: includeSteps,
          orderBy: { createdAt: "desc" },
        });
        return candidates.find((r) => amountMatches(r, amount)) ?? null;
      };

      const gradeMatch = await tryScope("Grade", employee.gradeId);
      if (gradeMatch) return gradeMatch;
      const designationMatch = await tryScope("Designation", employee.designationId);
      if (designationMatch) return designationMatch;

      const tenantCandidates = await tx.approvalMatrixRule.findMany({
        where: { tenantId, workflowType, matchScope: "Tenant", status: "Active", deletedAt: null },
        include: includeSteps,
        orderBy: { createdAt: "desc" },
      });
      return tenantCandidates.find((r) => amountMatches(r, amount)) ?? null;
    });
  }
}
