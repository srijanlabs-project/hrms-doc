import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { StrictStringPipe, StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { Roles } from "../../auth/decorators/roles.decorator";
import { BenefitsService } from "./benefits.service";
import { CreateBenefitPlanDto } from "./dto/create-plan.dto";
import { CreateEnrollmentWindowDto } from "./dto/create-enrollment-window.dto";
import { CreateLifeEventDto } from "./dto/create-life-event.dto";
import { EnrollBenefitDto } from "./dto/enroll.dto";
import { SetFlexBasketDto } from "./dto/set-flex-basket.dto";
import { WaiveBenefitDto } from "./dto/waive.dto";

const ADMIN_ROLES = ["org_admin", "hr_ops"];

/** HTTP only — no business logic. Spec: 08-submodule-specifications/14-compensation-and-benefits/{04-benefits-administration,05-flexible-benefits}.md */
@Controller("benefits")
export class BenefitsController {
  constructor(private readonly service: BenefitsService) {}

  @Get("plans")
  async listActivePlans() {
    const data = await this.service.listActivePlans();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Get("plans/admin")
  async listAllPlans() {
    const data = await this.service.listAllPlans();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("plans")
  @HttpCode(201)
  async createPlan(@Body() dto: CreateBenefitPlanDto) {
    const data = await this.service.createPlan(dto);
    return { data };
  }

  @Get("flex-basket")
  async getFlexBasketStatus() {
    const data = await this.service.getFlexBasketStatus();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("flex-basket")
  @HttpCode(200)
  async setFlexBasket(@Body() dto: SetFlexBasketDto) {
    const data = await this.service.setFlexBasket(dto.annualAmount);
    return { data };
  }

  @Get("enrollments/my")
  async listMine() {
    const data = await this.service.listMine();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Get("enrollments")
  async listAllEnrollments(@Query("status", new StrictStringPipe({ optional: true, field: "status", maxLength: 30 })) status?: string) {
    const data = await this.service.listAllEnrollments(status);
    return { data };
  }

  @Post("enrollments")
  @HttpCode(201)
  async enroll(@Body() dto: EnrollBenefitDto) {
    const data = await this.service.enroll(dto);
    return { data };
  }

  @Post("enrollments/:id/waive")
  @HttpCode(200)
  async waive(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: WaiveBenefitDto) {
    const data = await this.service.waive(id, dto.reason);
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("enrollments/:id/terminate")
  @HttpCode(200)
  async terminate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.terminate(id);
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("enrollments/:id/reinstate")
  @HttpCode(200)
  async reinstate(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.reinstate(id);
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Get("enrollment-windows")
  async listWindows() {
    const data = await this.service.listWindows();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("enrollment-windows")
  @HttpCode(201)
  async createWindow(@Body() dto: CreateEnrollmentWindowDto) {
    const data = await this.service.createWindow(dto);
    return { data };
  }

  @Get("life-events/my")
  async listMyLifeEvents() {
    const data = await this.service.listMyLifeEvents();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Get("life-events/pending")
  async listPendingLifeEvents() {
    const data = await this.service.listPendingLifeEvents();
    return { data };
  }

  @Roles(...ADMIN_ROLES)
  @Post("life-events/:id/verify")
  @HttpCode(200)
  async verifyLifeEvent(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.verifyLifeEvent(id);
    return { data };
  }

  @Post("life-events")
  @HttpCode(201)
  async recordLifeEvent(@Body() dto: CreateLifeEventDto) {
    const data = await this.service.recordLifeEvent(dto);
    return { data };
  }
}
