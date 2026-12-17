import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { StrictFinancialYearPipe } from "../../common/pipes/strict-pipes";
import { TaxReportService } from "./tax-report.service";

/** HTTP only — no business logic. org_admin/hr_ops only: tenant-wide tax reports. */
@Controller("payroll/tax-reports")
@Roles("org_admin", "hr_ops")
export class TaxReportController {
  constructor(private readonly service: TaxReportService) {}

  @Get("form-24q")
  async getForm24QSummary(@Query("financialYear", new StrictFinancialYearPipe()) financialYear: string) {
    return { data: await this.service.getForm24QSummary(financialYear) };
  }

  @Get("filing-readiness")
  async getFilingReadiness() {
    return { data: await this.service.getFilingReadiness() };
  }
}
