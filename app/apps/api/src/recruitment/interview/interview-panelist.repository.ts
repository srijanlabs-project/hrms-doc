import { Injectable } from "@nestjs/common";
import type { CompetencyScore, InterviewPanelist, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type PanelistWithScores = InterviewPanelist & { competencyScores: CompetencyScore[] };

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class InterviewPanelistRepository {
  constructor(private readonly prisma: PrismaService) {}

  addPanelist(tenantId: string, interviewRoundId: string, employeeId: string): Promise<InterviewPanelist> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.interviewPanelist.create({ data: { tenantId, interviewRoundId, employeeId } }),
    );
  }

  findForRound(tenantId: string, interviewRoundId: string): Promise<PanelistWithScores[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.interviewPanelist.findMany({ where: { tenantId, interviewRoundId }, include: { competencyScores: true } }),
    );
  }

  findById(tenantId: string, id: string): Promise<InterviewPanelist | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.interviewPanelist.findFirst({ where: { id, tenantId } }));
  }

  async submitScores(
    tenantId: string,
    panelistId: string,
    data: { recommendation: string; comments?: string; scores: { competencyName: string; score: number }[] },
  ): Promise<PanelistWithScores> {
    await this.prisma.withTenant(tenantId, async (tx) => {
      await tx.interviewPanelist.update({
        where: { id: panelistId },
        data: { recommendation: data.recommendation, comments: data.comments, submittedAt: new Date() },
      });
      await tx.competencyScore.deleteMany({ where: { tenantId, panelistId } });
      if (data.scores.length > 0) {
        await tx.competencyScore.createMany({
          data: data.scores.map((s) => ({ tenantId, panelistId, competencyName: s.competencyName, score: s.score })),
        });
      }
    });
    return (await this.prisma.withTenant(tenantId, (tx) =>
      tx.interviewPanelist.findFirst({ where: { id: panelistId, tenantId }, include: { competencyScores: true } }),
    )) as PanelistWithScores;
  }
}
