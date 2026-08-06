import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../platform/prisma/prisma.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError } from "../../platform/errors/errors";

export interface SourceOfHireSlice {
  source: string;
  hiredCount: number;
}

export interface PipelineStageCount {
  stage: string;
  count: number;
}

export interface RecruitmentAnalyticsSummary {
  averageTimeToFillDays: number;
  closedRequisitionCount: number;
  sourceOfHire: SourceOfHireSlice[];
  pipelineFunnel: PipelineStageCount[];
}

const PIPELINE_STAGES = ["Applied", "Screening", "Interview", "Offer", "Hired", "Rejected"];

/**
 * "Analytics: dedicated Recruitment analytics dashboard" catalog gap closure
 * — time-to-fill, source-of-hire, and pipeline conversion, live-computed
 * from existing Requisition/Application/Candidate data (no new schema, same
 * live-computation discipline as WorkforceAnalyticsService — this tenant's
 * hiring volume is small enough that recomputing per request is correct and
 * cheap).
 */
@Injectable()
export class RecruitmentAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async getSummary(): Promise<RecruitmentAnalyticsSummary> {
    const { tenantId } = this.requireAuthenticated();

    const closedRequisitions = await this.prisma.withTenant(tenantId, (tx) =>
      tx.requisition.findMany({
        where: { tenantId, status: "Closed", publishedAt: { not: null }, closedAt: { not: null } },
        select: { publishedAt: true, closedAt: true },
      }),
    );
    const fillDurationsDays = closedRequisitions.map(
      (r) => (r.closedAt!.getTime() - r.publishedAt!.getTime()) / 86_400_000,
    );
    const averageTimeToFillDays =
      fillDurationsDays.length > 0
        ? Number((fillDurationsDays.reduce((a, b) => a + b, 0) / fillDurationsDays.length).toFixed(1))
        : 0;

    const hiredApplications = await this.prisma.withTenant(tenantId, (tx) =>
      tx.application.findMany({
        where: { tenantId, stage: "Hired" },
        select: { candidate: { select: { source: true } } },
      }),
    );
    const sourceCounts = new Map<string, number>();
    for (const app of hiredApplications) {
      const source = app.candidate.source;
      sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
    }
    const sourceOfHire = [...sourceCounts.entries()]
      .map(([source, hiredCount]) => ({ source, hiredCount }))
      .sort((a, b) => b.hiredCount - a.hiredCount);

    const allApplications = await this.prisma.withTenant(tenantId, (tx) =>
      tx.application.findMany({ where: { tenantId }, select: { stage: true } }),
    );
    const stageCounts = new Map<string, number>();
    for (const app of allApplications) {
      stageCounts.set(app.stage, (stageCounts.get(app.stage) ?? 0) + 1);
    }
    const pipelineFunnel = PIPELINE_STAGES.map((stage) => ({ stage, count: stageCounts.get(stage) ?? 0 }));

    return {
      averageTimeToFillDays,
      closedRequisitionCount: closedRequisitions.length,
      sourceOfHire,
      pipelineFunnel,
    };
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
