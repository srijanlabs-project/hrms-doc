import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ApplyCtcStructureTemplateDto } from "./dto/apply-ctc-structure-template.dto";
import { CreateCtcStructureTemplateDto } from "./dto/create-ctc-structure-template.dto";
import { CtcStructureTemplateService } from "./ctc-structure-template.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Per-Grade reusable CTC structures, applied via setCtcStructure. */
@Controller("payroll/ctc-templates")
@Roles("org_admin", "hr_ops")
export class CtcStructureTemplateController {
  constructor(private readonly service: CtcStructureTemplateService) {}

  @Post()
  async createOrReplace(@Body() dto: CreateCtcStructureTemplateDto) {
    const data = await this.service.createOrReplace(dto);
    return { data };
  }

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Get("grade/:gradeId")
  async findByGrade(@Param("gradeId", new StrictUuidPipe({ field: "gradeId" })) gradeId: string) {
    const data = await this.service.findByGrade(gradeId);
    return { data };
  }

  @Post("apply")
  async apply(@Body() dto: ApplyCtcStructureTemplateDto) {
    const data = await this.service.applyToEmployee(dto);
    return { data };
  }
}
