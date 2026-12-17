import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { WorkforceAnalyticsService } from "./workforce-analytics.service";

import { StrictIntPipe } from "../../common/pipes/strict-pipes";
/** W5·E25 Analytics and BI — workforce headcount/attrition trend. */
@Roles("org_admin", "hr_ops")
@Controller("analytics/workforce")
export class WorkforceAnalyticsController {
  constructor(private readonly service: WorkforceAnalyticsService) {}

  @Get("trend")
  async getTrend(@Query("months", new StrictIntPipe({ field: "months", min: 1, max: 60, optional: true })) months?: number) {
    const data = await this.service.getTrend(months ?? 12);
    return { data };
  }

  @Get("executive-summary")
  async getExecutiveSummary() {
    const data = await this.service.getExecutiveSummary();
    return { data };
  }
}
