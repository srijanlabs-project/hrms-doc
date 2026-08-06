import { Injectable } from "@nestjs/common";
import type { LearningQuestion } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class AssessmentQuestionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    tenantId: string,
    courseId: string,
    data: { questionText: string; options: string[]; correctOptionIndex: number; points?: number },
  ): Promise<LearningQuestion> {
    return this.prisma.withTenant(tenantId, (tx) => tx.learningQuestion.create({ data: { tenantId, courseId, ...data } }));
  }

  findForCourse(tenantId: string, courseId: string): Promise<LearningQuestion[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.learningQuestion.findMany({ where: { tenantId, courseId }, orderBy: { createdAt: "asc" } }),
    );
  }

  findByIds(tenantId: string, ids: string[]): Promise<LearningQuestion[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.withTenant(tenantId, (tx) => tx.learningQuestion.findMany({ where: { tenantId, id: { in: ids } } }));
  }

  delete(tenantId: string, id: string): Promise<LearningQuestion> {
    return this.prisma.withTenant(tenantId, (tx) => tx.learningQuestion.delete({ where: { id } }));
  }
}
