import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator";
import { AddPreboardingTasksDto } from "./dto/add-preboarding-tasks.dto";
import { RequestDocumentsBulkDto } from "./dto/request-documents-bulk.dto";
import { OnboardingService } from "./onboarding.service";
import { StrictUuidPipe } from "../common/pipes/strict-pipes";

/** HTTP only — no business logic. HR control center: all cases. Spec: 08-submodule-specifications/02-people-management/09-onboarding.md */
@Controller("onboarding/cases")
@Roles("org_admin", "hr_ops")
export class OnboardingAdminController {
  constructor(private readonly service: OnboardingService) {}

  @Get()
  async listAll() {
    const data = await this.service.listAll();
    return { data };
  }

  @Get(":id")
  async getById(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.getById(id);
    return { data };
  }

  @Post(":id/activate")
  @HttpCode(200)
  async activate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.activate(id);
    return { data };
  }

  @Post("tasks/:taskId/waive")
  @HttpCode(200)
  async waiveTask(@Param("taskId", new StrictUuidPipe({ field: "taskId" })) taskId: string) {
    const data = await this.service.waiveTask(taskId);
    return { data };
  }

  @Post(":id/request-documents")
  @HttpCode(201)
  async requestDocumentsBulk(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: RequestDocumentsBulkDto) {
    const data = await this.service.requestDocumentsBulk(id, dto);
    return { data };
  }

  /** "Preboarding" catalog gap closure. */
  @Post(":id/preboarding-tasks")
  @HttpCode(201)
  async addPreboardingTasks(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddPreboardingTasksDto) {
    const data = await this.service.addPreboardingTasks(id, dto);
    return { data };
  }
}
