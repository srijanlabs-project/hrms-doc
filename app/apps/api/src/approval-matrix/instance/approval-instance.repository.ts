import { Injectable } from "@nestjs/common";
import type { ApprovalInstance, ApprovalStepInstance } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type InstanceWithSteps = ApprovalInstance & { steps: ApprovalStepInstance[] };

const includeSteps = { steps: { orderBy: { stepOrder: "asc" as const } } };

export type NewStepInstance = {
  stepOrder: number;
  stepType: string;
  roleName?: string | null;
  approverEmployeeId?: string | null;
  approverUserId?: string | null;
  status: "Pending" | "Skipped";
};

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class ApprovalInstanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: { workflowType: string; sourceId: string; ruleId: string }): Promise<ApprovalInstance> {
    return this.prisma.withTenant(tenantId, (tx) => tx.approvalInstance.create({ data: { tenantId, ...data } }));
  }

  findBySource(tenantId: string, workflowType: string, sourceId: string): Promise<InstanceWithSteps | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalInstance.findFirst({
        where: { tenantId, workflowType, sourceId },
        include: includeSteps,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  addStep(tenantId: string, instanceId: string, step: NewStepInstance): Promise<ApprovalStepInstance> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalStepInstance.create({ data: { tenantId, instanceId, ...step } }),
    );
  }

  setCurrentStep(tenantId: string, instanceId: string, currentStepOrder: number): Promise<ApprovalInstance> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalInstance.update({ where: { id: instanceId }, data: { currentStepOrder } }),
    );
  }

  decideStep(
    tenantId: string,
    stepInstanceId: string,
    data: { status: "Approved" | "Rejected"; decidedByUserId: string; decisionNote?: string },
  ): Promise<ApprovalStepInstance> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalStepInstance.update({
        where: { id: stepInstanceId },
        data: { ...data, decidedAt: new Date() },
      }),
    );
  }

  finalizeInstance(tenantId: string, instanceId: string, status: "Approved" | "Rejected"): Promise<ApprovalInstance> {
    return this.prisma.withTenant(tenantId, (tx) => tx.approvalInstance.update({ where: { id: instanceId }, data: { status } }));
  }
}
