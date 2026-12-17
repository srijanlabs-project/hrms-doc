import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CompensationService } from "./compensation.service";
import { SetCompensationDto } from "./dto/set-compensation.dto";
import { SetCtcStructureDto } from "./dto/set-ctc-structure.dto";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/09-payroll/01-salary-structures.md */
@Controller("payroll/compensation")
@Roles("org_admin", "hr_ops")
export class CompensationController {
  constructor(private readonly service: CompensationService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  async set(@Body() dto: SetCompensationDto) {
    const data = await this.service.set(dto);
    return { data };
  }

  @Post("ctc-structure")
  async setCtcStructure(@Body() dto: SetCtcStructureDto) {
    const data = await this.service.setCtcStructure(dto);
    return { data };
  }

  @Get(":employeeId/history")
  async history(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.history(employeeId);
    return { data };
  }

  @Get(":employeeId/ctc-breakdown")
  async ctcBreakdown(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.ctcBreakdown(employeeId);
    return { data };
  }
}
