import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { MilestoneCelebrationService } from "./milestone-celebration.service";

/** HTTP only — no business logic. */
@Controller("experience/milestones")
export class MilestoneCelebrationController {
  constructor(private readonly service: MilestoneCelebrationService) {}

  @Get("recent")
  async listRecent() {
    return { data: await this.service.listRecent() };
  }

  @Roles("org_admin", "hr_ops")
  @Post("run-now")
  @HttpCode(200)
  async runNow() {
    await this.service.runNow();
    return { data: { triggered: true } };
  }
}
