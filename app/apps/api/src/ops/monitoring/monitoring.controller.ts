import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateAlertRuleDto } from "./dto/create-alert-rule.dto";
import { MonitoringService } from "./monitoring.service";

/** HTTP only — no business logic. */
@Controller("ops/monitoring")
@Roles("org_admin", "hr_ops")
export class MonitoringController {
  constructor(private readonly service: MonitoringService) {}

  @Get("snapshots")
  async listSnapshots() {
    const data = await this.service.listSnapshots();
    return { data };
  }

  @Post("snapshots")
  @HttpCode(201)
  async captureSnapshot() {
    const data = await this.service.captureSnapshot();
    return { data };
  }

  @Get("alert-rules")
  async listAlertRules() {
    const data = await this.service.listAlertRules();
    return { data };
  }

  @Post("alert-rules")
  @HttpCode(201)
  async createAlertRule(@Body() dto: CreateAlertRuleDto) {
    const data = await this.service.createAlertRule(dto);
    return { data };
  }
}
