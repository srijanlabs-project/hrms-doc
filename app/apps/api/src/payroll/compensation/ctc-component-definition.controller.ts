import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CtcComponentDefinitionService } from "./ctc-component-definition.service";
import { CreateCtcComponentDefinitionDto } from "./dto/create-ctc-component-definition.dto";

/** HTTP only — no business logic. CTC structuring catalog (Basic/HRA/LTA/Conveyance/Medical/Special Allowance). */
@Controller("payroll/ctc-components")
@Roles("org_admin", "hr_ops")
export class CtcComponentDefinitionController {
  constructor(private readonly service: CtcComponentDefinitionService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateCtcComponentDefinitionDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post("ensure-defaults")
  @HttpCode(200)
  async ensureDefaults() {
    const data = await this.service.ensureDefaults();
    return { data };
  }
}
