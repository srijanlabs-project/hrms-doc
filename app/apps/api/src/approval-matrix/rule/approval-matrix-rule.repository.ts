import { Injectable } from "@nestjs/common";
import type { ApprovalMatrixRule, ApprovalMatrixStep } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateApprovalMatrixRuleDto } from "./dto/create-approval-matrix-rule.dto";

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
              roleName: step.roleName,
            })),
          },
        },
        include: includeSteps,
      }),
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
