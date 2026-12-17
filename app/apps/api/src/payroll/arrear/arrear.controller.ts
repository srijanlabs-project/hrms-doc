import { Controller, Get, Param } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ArrearService } from "./arrear.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Spec: 08-submodule-specifications/09-payroll/04-arrears-and-retro-pay.md */
@Controller("payroll/arrears")
@Roles("org_admin", "hr_ops")
export class ArrearController {
  constructor(private readonly service: ArrearService) {}

  @Get("employee/:employeeId")
  async listForEmployee(@Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    const data = await this.service.listForEmployee(employeeId);
    return { data };
  }
}
