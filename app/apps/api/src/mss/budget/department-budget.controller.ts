import { Body, Controller, Get, Param, Put, Query } from "@nestjs/common";
import { StrictStringPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { ValidationAppError } from "../../platform/errors/errors";
import { Roles } from "../../auth/decorators/roles.decorator";
import { SetDepartmentBudgetDto } from "./dto/set-department-budget.dto";
import { DepartmentBudgetService } from "./department-budget.service";

function parseYear(year?: string): number | undefined {
  if (!year) return undefined;
  const parsed = /^\d{4}$/.test(year) ? parseInt(year, 10) : NaN;
  if (Number.isNaN(parsed) || parsed < 2000 || parsed > 2100) {
    throw new ValidationAppError([{ field: "year", code: "INVALID_YEAR", message: "year must be a four-digit year." }]);
  }
  return parsed;
}

const yearPipe = new StrictStringPipe({ optional: true, field: "year", maxLength: 4 });

/** HTTP only — no business logic. W5·P gap closure ("budget approvals"). */
@Controller("mss/budget")
export class DepartmentBudgetController {
  constructor(private readonly service: DepartmentBudgetService) {}

  /** Department spend vs budget is management information — managers and HR only, not every employee. */
  @Get("mine")
  @Roles("org_admin", "hr_ops", "manager")
  async getMine(@Query("year", yearPipe) year?: string) {
    const data = await this.service.getMine(parseYear(year));
    return { data };
  }

  @Get("departments/:departmentId")
  @Roles("org_admin", "hr_ops")
  async getForDepartment(@Param("departmentId", new StrictUuidPipe({ field: "departmentId" })) departmentId: string, @Query("year", yearPipe) year?: string) {
    const data = await this.service.getForDepartment(departmentId, parseYear(year));
    return { data };
  }

  @Put("departments/:departmentId")
  @Roles("org_admin", "hr_ops")
  async setAllocation(@Param("departmentId", new StrictUuidPipe({ field: "departmentId" })) departmentId: string, @Body() dto: SetDepartmentBudgetDto) {
    const data = await this.service.setAllocation(departmentId, dto);
    return { data };
  }
}
