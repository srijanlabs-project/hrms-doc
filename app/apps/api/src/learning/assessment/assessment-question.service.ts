import { Injectable } from "@nestjs/common";
import { CurrentEmployeeService } from "../../people/current-employee.service";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CourseRepository } from "../course/course.repository";
import { EnrollmentRepository } from "../enrollment/enrollment.repository";
import { EnrollmentService } from "../enrollment/enrollment.service";
import { AssessmentQuestionRepository } from "./assessment-question.repository";
import type { CreateQuestionDto } from "./dto/create-question.dto";
import type { SubmitQuizDto } from "./dto/submit-quiz.dto";

/** "Assessment quiz/question-bank engine" catalog gap closure. */
@Injectable()
export class AssessmentQuestionService {
  constructor(
    private readonly repository: AssessmentQuestionRepository,
    private readonly courseRepository: CourseRepository,
    private readonly enrollmentRepository: EnrollmentRepository,
    private readonly enrollmentService: EnrollmentService,
    private readonly currentEmployee: CurrentEmployeeService,
    private readonly requestContext: RequestContextService,
  ) {}

  /** org_admin/hr_ops only — see controller's @Roles guard. */
  async addQuestion(courseId: string, dto: CreateQuestionDto) {
    const { tenantId } = this.requireAuthenticated();
    const course = await this.courseRepository.findById(tenantId, courseId);
    if (!course) {
      throw new NotFoundAppError("OBJ-COURSE", "Course not found.");
    }
    if (dto.correctOptionIndex >= dto.options.length) {
      throw new ValidationAppError([
        { field: "correctOptionIndex", code: "OUT_OF_RANGE", message: "correctOptionIndex must be a valid index into options." },
      ]);
    }
    return this.repository.create(tenantId, courseId, dto);
  }

  /** org_admin/hr_ops only — includes correctOptionIndex, for bank management. */
  async listQuestionsAdmin(courseId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForCourse(tenantId, courseId);
  }

  /** Employee-facing — strips correctOptionIndex so the answer key isn't shipped to the client taking the quiz. */
  async listQuestionsForQuiz(courseId: string) {
    const { tenantId } = await this.currentEmployee.resolve();
    const questions = await this.repository.findForCourse(tenantId, courseId);
    return questions.map(({ correctOptionIndex: _correctOptionIndex, ...rest }) => rest);
  }

  async removeQuestion(id: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.delete(tenantId, id);
  }

  /** Computes score/maxScore from the question bank, then rides the exact same submitAssessment() pass/fail path a manually-entered score would. */
  async submitQuiz(enrollmentId: string, dto: SubmitQuizDto) {
    const { tenantId, employee } = await this.currentEmployee.resolve();
    const enrollment = await this.enrollmentRepository.findById(tenantId, enrollmentId);
    if (!enrollment || enrollment.employeeId !== employee.id) {
      throw new NotFoundAppError("OBJ-ENROLLMENT", "Enrollment not found.");
    }
    const questions = await this.repository.findForCourse(tenantId, enrollment.courseId);
    const questionById = new Map(questions.map((q) => [q.id, q]));

    let score = 0;
    const maxScore = questions.reduce((sum, q) => sum + q.points, 0);
    // One answer per question: the last-submitted answer wins, so repeating a correct answer can't inflate the score.
    const answersByQuestion = new Map(dto.answers.map((a) => [a.questionId, a]));
    for (const answer of answersByQuestion.values()) {
      const question = questionById.get(answer.questionId);
      if (question && question.correctOptionIndex === answer.selectedOptionIndex) {
        score += question.points;
      }
    }
    return this.enrollmentService.submitAssessment(enrollmentId, score, maxScore);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
