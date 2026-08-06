import { Injectable } from "@nestjs/common";
import { ApplicationRepository } from "../candidate/application.repository";
import { CandidateAssessmentRepository } from "../candidate/candidate-assessment.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { RequisitionRepository } from "../requisition/requisition.repository";
import { AssessmentQuestionRepository } from "./assessment-question.repository";
import type { CreateRecruitmentQuestionDto } from "./dto/create-recruitment-question.dto";
import type { SubmitTestDto } from "./dto/submit-test.dto";

/** "Online screening/assessment test engine" + "score-based auto-filter/stage-gating" catalog gap closures. */
@Injectable()
export class AssessmentQuestionService {
  constructor(
    private readonly repository: AssessmentQuestionRepository,
    private readonly requisitionRepository: RequisitionRepository,
    private readonly applicationRepository: ApplicationRepository,
    private readonly candidateAssessmentRepository: CandidateAssessmentRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async addQuestion(requisitionId: string, dto: CreateRecruitmentQuestionDto) {
    const { tenantId } = this.requireAuthenticated();
    const requisition = await this.requisitionRepository.findById(tenantId, requisitionId);
    if (!requisition) {
      throw new NotFoundAppError("OBJ-REQUISITION", "Requisition not found.");
    }
    if (dto.correctOptionIndex >= dto.options.length) {
      throw new ValidationAppError([
        { field: "correctOptionIndex", code: "OUT_OF_RANGE", message: "correctOptionIndex must be a valid index into options." },
      ]);
    }
    return this.repository.create(tenantId, requisitionId, dto);
  }

  async listQuestionsAdmin(requisitionId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForRequisition(tenantId, requisitionId);
  }

  /** Candidate-facing — strips correctOptionIndex so the answer key isn't shipped to whoever takes the test. */
  async listQuestionsForTest(requisitionId: string) {
    const { tenantId } = this.requireAuthenticated();
    const questions = await this.repository.findForRequisition(tenantId, requisitionId);
    return questions.map(({ correctOptionIndex: _correctOptionIndex, ...rest }) => rest);
  }

  async removeQuestion(id: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.delete(tenantId, id);
  }

  /**
   * Computes score/maxScore from the requisition's question bank, then
   * records it as a CandidateAssessment(type="Screening", autoScored=true) —
   * the exact row ApplicationService.advance() checks for stage-gating.
   */
  async submitTest(applicationId: string, dto: SubmitTestDto) {
    const { tenantId, userId } = this.requireAuthenticated();
    const application = await this.applicationRepository.findById(tenantId, applicationId);
    if (!application) {
      throw new NotFoundAppError("OBJ-APPLICATION", "Application not found.");
    }
    const questions = await this.repository.findForRequisition(tenantId, application.requisitionId);
    const questionById = new Map(questions.map((q) => [q.id, q]));

    let score = 0;
    const maxScore = questions.reduce((sum, q) => sum + q.points, 0);
    for (const answer of dto.answers) {
      const question = questionById.get(answer.questionId);
      if (question && question.correctOptionIndex === answer.selectedOptionIndex) {
        score += question.points;
      }
    }

    const now = new Date();
    return this.candidateAssessmentRepository.create(tenantId, {
      candidateId: application.candidateId,
      applicationId,
      type: "Screening",
      score,
      maxScore,
      administeredByUserId: userId,
      startedAt: now,
      submittedAt: now,
      autoScored: true,
    });
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
