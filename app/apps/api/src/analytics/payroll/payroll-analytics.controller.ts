import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { PayrollAnalyticsService } from "./payroll-analytics.service";

import { StrictIntPipe } from "../../common/pipes/strict-pipes";
/** "Analytics: dedicated Payroll analytics dashboard" catalog gap closure. */
@Roles("org_admin", "hr_ops")
@Controller("analytics/payroll")
export class PayrollAnalyticsController {
  constructor(private readonly service: PayrollAnalyticsService) {}

  @Get("cost-trend")
  async getCostTrend(@Query("months", new StrictIntPipe({ field: "months", min: 1, max: 60, optional: true })) months?: number) {
    const data = await this.service.getCostTrend(months ?? 12);
    return { data };
  }

  @Get("department-breakdown")
  async getDepartmentCostBreakdown() {
    const data = await this.service.getDepartmentCostBreakdown();
    return { data };
  }
}
