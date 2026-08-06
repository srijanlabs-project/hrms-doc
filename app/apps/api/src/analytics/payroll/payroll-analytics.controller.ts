import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { PayrollAnalyticsService } from "./payroll-analytics.service";

/** "Analytics: dedicated Payroll analytics dashboard" catalog gap closure. */
@Roles("org_admin", "hr_ops")
@Controller("analytics/payroll")
export class PayrollAnalyticsController {
  constructor(private readonly service: PayrollAnalyticsService) {}

  @Get("cost-trend")
  async getCostTrend(@Query("months") months?: string) {
    const parsed = months ? Number.parseInt(months, 10) : 12;
    const data = await this.service.getCostTrend(Number.isFinite(parsed) ? parsed : 12);
    return { data };
  }

  @Get("department-breakdown")
  async getDepartmentCostBreakdown() {
    const data = await this.service.getDepartmentCostBreakdown();
    return { data };
  }
}
