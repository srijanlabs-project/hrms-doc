import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AssessmentQuestionService } from "./assessment-question.service";
import { CreateQuestionDto } from "./dto/create-question.dto";
import { SubmitQuizDto } from "./dto/submit-quiz.dto";

/** HTTP only — no business logic. */
@Controller("learning")
export class AssessmentQuestionController {
  constructor(private readonly service: AssessmentQuestionService) {}

  @Roles("org_admin", "hr_ops")
  @Get("courses/:courseId/questions/admin")
  async listQuestionsAdmin(@Param("courseId", new StrictUuidPipe()) courseId: string) {
    return { data: await this.service.listQuestionsAdmin(courseId) };
  }

  @Roles("org_admin", "hr_ops")
  @Post("courses/:courseId/questions")
  @HttpCode(201)
  async addQuestion(@Param("courseId", new StrictUuidPipe()) courseId: string, @Body() dto: CreateQuestionDto) {
    return { data: await this.service.addQuestion(courseId, dto) };
  }

  @Roles("org_admin", "hr_ops")
  @Delete("questions/:id")
  @HttpCode(200)
  async removeQuestion(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.removeQuestion(id);
    return { data: { deleted: true } };
  }

  @Get("courses/:courseId/questions")
  async listQuestionsForQuiz(@Param("courseId", new StrictUuidPipe()) courseId: string) {
    return { data: await this.service.listQuestionsForQuiz(courseId) };
  }

  @Post("enrollments/:enrollmentId/submit-quiz")
  @HttpCode(200)
  async submitQuiz(@Param("enrollmentId", new StrictUuidPipe()) enrollmentId: string, @Body() dto: SubmitQuizDto) {
    return { data: await this.service.submitQuiz(enrollmentId, dto) };
  }
}
