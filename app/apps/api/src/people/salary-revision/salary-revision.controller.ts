import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { RequiresPermission } from "../../auth/decorators/requires-permission.decorator";
import { CreateSalaryRevisionDto } from "./dto/create-salary-revision.dto";
import { DecideSalaryRevisionDto } from "./dto/decide-salary-revision.dto";
import { SalaryRevisionService } from "./salary-revision.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/02-people-management/12-salary-revision.md */
@Roles("org_admin", "hr_ops")
@Controller("people")
export class SalaryRevisionController {
  constructor(private readonly service: SalaryRevisionService) {}

  @Get("employees/:employeeId/salary-revisions")
  async listForEmployee(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.listForEmployee(employeeId);
    return { data };
  }

  @Get("salary-revisions")
  async listAll() {
    const data = await this.service.listAll();
    return { data };
  }

  @Post("employees/:employeeId/salary-revisions")
  @HttpCode(201)
  async propose(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string, @Body() dto: CreateSalaryRevisionDto) {
    const data = await this.service.propose(employeeId, dto);
    return { data };
  }

  @Post("salary-revisions/:id/approve")
  @RequiresPermission("salary.revision.approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideSalaryRevisionDto) {
    const data = await this.service.approve(id, dto.note);
    return { data };
  }

  @Post("salary-revisions/:id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideSalaryRevisionDto) {
    const data = await this.service.reject(id, dto.note);
    return { data };
  }

  @Post("salary-revisions/:id/apply")
  @HttpCode(200)
  async apply(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.apply(id);
    return { data };
  }
}
