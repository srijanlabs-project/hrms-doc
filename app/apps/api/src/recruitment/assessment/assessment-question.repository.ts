import { Injectable } from "@nestjs/common";
import type { RecruitmentAssessmentQuestion } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";
import type { CreateRecruitmentQuestionDto } from "./dto/create-recruitment-question.dto";

@Injectable()
export class AssessmentQuestionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, requisitionId: string, dto: CreateRecruitmentQuestionDto): Promise<RecruitmentAssessmentQuestion> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.recruitmentAssessmentQuestion.create({
        data: {
          tenantId,
          requisitionId,
          questionText: dto.questionText,
          options: dto.options,
          correctOptionIndex: dto.correctOptionIndex,
          points: dto.points ?? 1,
        },
      }),
    );
  }

  findForRequisition(tenantId: string, requisitionId: string): Promise<RecruitmentAssessmentQuestion[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.recruitmentAssessmentQuestion.findMany({ where: { tenantId, requisitionId }, orderBy: { createdAt: "asc" } }),
    );
  }

  async delete(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.recruitmentAssessmentQuestion.deleteMany({ where: { id, tenantId } }));
  }
}
