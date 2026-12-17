import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AssessmentQuestionService } from "./assessment-question.service";
import { CreateRecruitmentQuestionDto } from "./dto/create-recruitment-question.dto";
import { SubmitTestDto } from "./dto/submit-test.dto";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** "Online screening/assessment test engine" + "score-based auto-filter/stage-gating" catalog gap closures. HTTP only — no business logic. */
@Controller("recruitment")
export class AssessmentQuestionController {
  constructor(private readonly service: AssessmentQuestionService) {}

  @Roles("org_admin", "hr_ops")
  @Get("requisitions/:requisitionId/questions/admin")
  async listAdmin(@Param("requisitionId", new StrictUuidPipe({ field: "requisitionId" })) requisitionId: string) {
    const data = await this.service.listQuestionsAdmin(requisitionId);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post("requisitions/:requisitionId/questions")
  @HttpCode(201)
  async create(@Param("requisitionId", new StrictUuidPipe({ field: "requisitionId" })) requisitionId: string, @Body() dto: CreateRecruitmentQuestionDto) {
    const data = await this.service.addQuestion(requisitionId, dto);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Delete("questions/:id")
  @HttpCode(204)
  async remove(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.removeQuestion(id);
  }

  @Roles("org_admin", "hr_ops")
  @Get("requisitions/:requisitionId/questions")
  async listForTest(@Param("requisitionId", new StrictUuidPipe({ field: "requisitionId" })) requisitionId: string) {
    const data = await this.service.listQuestionsForTest(requisitionId);
    return { data };
  }

  @Roles("org_admin", "hr_ops")
  @Post("applications/:applicationId/submit-test")
  @HttpCode(201)
  async submitTest(@Param("applicationId", new StrictUuidPipe({ field: "applicationId" })) applicationId: string, @Body() dto: SubmitTestDto) {
    const data = await this.service.submitTest(applicationId, dto);
    return { data };
  }
}
