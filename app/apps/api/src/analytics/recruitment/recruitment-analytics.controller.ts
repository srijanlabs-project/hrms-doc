import { Controller, Get } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { RecruitmentAnalyticsService } from "./recruitment-analytics.service";

/** "Analytics: dedicated Recruitment analytics dashboard" catalog gap closure. */
@Roles("org_admin", "hr_ops")
@Controller("analytics/recruitment")
export class RecruitmentAnalyticsController {
  constructor(private readonly service: RecruitmentAnalyticsService) {}

  @Get("summary")
  async getSummary() {
    const data = await this.service.getSummary();
    return { data };
  }
}
