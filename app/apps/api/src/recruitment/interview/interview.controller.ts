import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddPanelistDto } from "./dto/add-panelist.dto";
import { ScheduleInterviewDto } from "./dto/schedule-interview.dto";
import { SubmitFeedbackDto } from "./dto/submit-feedback.dto";
import { SubmitPanelistScoreDto } from "./dto/submit-panelist-score.dto";
import { InterviewService } from "./interview.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 06-interview-scheduling.md, 07-interview-feedback.md. */
@Controller("recruitment/interviews")
@Roles("org_admin", "hr_ops")
export class InterviewController {
  constructor(private readonly service: InterviewService) {}

  @Get()
  async listForApplication(@Query("applicationId", new StrictUuidPipe({ field: "applicationId" })) applicationId: string) {
    const data = await this.service.listForApplication(applicationId);
    return { data };
  }

  @Post()
  @HttpCode(201)
  async schedule(@Body() dto: ScheduleInterviewDto) {
    const data = await this.service.schedule(dto);
    return { data };
  }

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.cancel(id);
    return { data };
  }

  @Post(":id/feedback")
  @HttpCode(201)
  async submitFeedback(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: SubmitFeedbackDto) {
    const data = await this.service.submitFeedback(id, dto);
    return { data };
  }

  @Get(":id/panelists")
  async listPanelists(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.listPanelists(id);
    return { data };
  }

  @Post(":id/panelists")
  @HttpCode(201)
  async addPanelist(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddPanelistDto) {
    const data = await this.service.addPanelist(id, dto);
    return { data };
  }

  @Post("panelists/:panelistId/scores")
  @HttpCode(200)
  async submitPanelistScores(@Param("panelistId", new StrictUuidPipe({ field: "panelistId" })) panelistId: string, @Body() dto: SubmitPanelistScoreDto) {
    const data = await this.service.submitPanelistScores(panelistId, dto);
    return { data };
  }
}
