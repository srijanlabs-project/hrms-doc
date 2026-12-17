import { Injectable } from "@nestjs/common";
import { Prisma as PrismaNs } from "@prisma/client";
import type { Prisma, Survey, SurveyAnswer, SurveyQuestion, SurveyResponse } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

export type SurveyWithQuestions = Survey & { questions: SurveyQuestion[] };
export type SurveyResponseWithAnswers = SurveyResponse & { answers: SurveyAnswer[] };

const includeQuestions = {
  questions: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.SurveyInclude;

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class SurveyRepository {
  constructor(private readonly prisma: PrismaService) {}

  createWithQuestions(
    tenantId: string,
    data: {
      title: string;
      description?: string;
      type: string;
      isAnonymous: boolean;
      createdByUserId: string;
      questions: { text: string; type: string; sortOrder: number }[];
    },
  ): Promise<SurveyWithQuestions> {
    const { questions, ...surveyData } = data;
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.create({
        data: {
          ...surveyData,
          tenantId,
          questions: { create: questions.map((q) => ({ ...q, tenantId })) },
        },
        include: includeQuestions,
      }),
    );
  }

  findById(tenantId: string, id: string): Promise<SurveyWithQuestions | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.findFirst({ where: { id, tenantId }, include: includeQuestions }),
    );
  }

  findAllForAdmin(tenantId: string): Promise<SurveyWithQuestions[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.findMany({ where: { tenantId }, include: includeQuestions, orderBy: { createdAt: "desc" } }),
    );
  }

  findPublished(tenantId: string): Promise<SurveyWithQuestions[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.findMany({
        where: { tenantId, status: { in: ["Published", "Closed"] } },
        include: includeQuestions,
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async publish(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.updateMany({
        where: { id, tenantId, status: "Draft" },
        data: { status: "Published", publishedAt: new Date() },
      }),
    );
    return result.count;
  }

  async close(tenantId: string, id: string): Promise<number> {
    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.survey.updateMany({
        where: { id, tenantId, status: "Published" },
        data: { status: "Closed", closedAt: new Date() },
      }),
    );
    return result.count;
  }

  /** "Has responded" lookup — reads the separate marker table, never the (possibly anonymous) answers. */
  findRespondent(tenantId: string, surveyId: string, employeeId: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.surveyRespondent.findFirst({ where: { tenantId, surveyId, employeeId } }));
  }

  findRespondentsForEmployee(tenantId: string, employeeId: string) {
    return this.prisma.withTenant(tenantId, (tx) => tx.surveyRespondent.findMany({ where: { tenantId, employeeId } }));
  }

  /**
   * One transaction: insert the respondent marker (unique -> single submission) and the answers. For an
   * anonymous survey the stored response carries NO employeeId and a day-coarsened timestamp, so nothing
   * links the answers to the marker. Returns null when the employee had already responded.
   */
  async createResponse(
    tenantId: string,
    data: {
      surveyId: string;
      employeeId: string;
      anonymous: boolean;
      answers: { questionId: string; ratingValue?: number; textValue?: string }[];
    },
  ): Promise<SurveyResponseWithAnswers | null> {
    const { answers, anonymous, employeeId, surveyId } = data;
    try {
      return await this.prisma.withTenant(tenantId, async (tx) => {
        await tx.surveyRespondent.create({ data: { tenantId, surveyId, employeeId } });
        const submittedAt = new Date();
        if (anonymous) submittedAt.setUTCHours(0, 0, 0, 0);
        return tx.surveyResponse.create({
          data: {
            tenantId,
            surveyId,
            employeeId: anonymous ? null : employeeId,
            submittedAt,
            answers: { create: answers.map((a) => ({ ...a, tenantId })) },
          },
          include: { answers: true },
        });
      });
    } catch (err) {
      if (err instanceof PrismaNs.PrismaClientKnownRequestError && err.code === "P2002") return null;
      throw err;
    }
  }

  findResponsesWithAnswers(tenantId: string, surveyId: string): Promise<SurveyResponseWithAnswers[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.surveyResponse.findMany({ where: { tenantId, surveyId }, include: { answers: true } }),
    );
  }
}
