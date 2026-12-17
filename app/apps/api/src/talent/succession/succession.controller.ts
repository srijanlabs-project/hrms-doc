import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddSuccessorDto } from "./dto/add-successor.dto";
import { CreateCriticalRoleDto } from "./dto/create-critical-role.dto";
import { CreateReviewCycleDto } from "./dto/create-review-cycle.dto";
import { UpdateSuccessorDto } from "./dto/update-successor.dto";
import { SuccessionService } from "./succession.service";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/**
 * HTTP only — no business logic. Spec: 08-submodule-specifications/13-talent-management/01-succession-planning.md.
 * Confidential per the spec — org_admin/hr_ops only, no employee self-service.
 */
@Controller("talent/succession")
@Roles("org_admin", "hr_ops")
export class SuccessionController {
  constructor(private readonly service: SuccessionService) {}

  @Get("roles")
  async listRoles(@Query("includeInactive", new StrictStringPipe({ field: "includeInactive", optional: true, maxLength: 10 })) includeInactive?: string) {
    const data = await this.service.listRoles(includeInactive !== "true");
    return { data };
  }

  @Get("workforce-planning")
  async getWorkforcePlanningView() {
    const data = await this.service.getWorkforcePlanningView();
    return { data };
  }

  @Get("bench-strength")
  async getBenchStrength() {
    const data = await this.service.getBenchStrength();
    return { data };
  }

  @Post("roles")
  @HttpCode(201)
  async createRole(@Body() dto: CreateCriticalRoleDto) {
    const data = await this.service.createRole(dto);
    return { data };
  }

  @Post("roles/:id/deactivate")
  @HttpCode(200)
  async deactivateRole(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.deactivateRole(id);
    return { data };
  }

  @Post("roles/:id/successors")
  @HttpCode(201)
  async addSuccessor(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: AddSuccessorDto) {
    const data = await this.service.addSuccessor(id, dto);
    return { data };
  }

  @Post("successors/:id")
  @HttpCode(200)
  async updateSuccessor(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateSuccessorDto) {
    const data = await this.service.updateSuccessor(id, dto);
    return { data };
  }

  @Post("successors/:id/remove")
  @HttpCode(200)
  async removeSuccessor(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.removeSuccessor(id);
    return { data };
  }

  @Post("run-now")
  @HttpCode(200)
  async runNow() {
    await this.service.runNow();
    return { data: { triggered: true } };
  }

  @Get("review-cycles")
  async listReviewCycles() {
    const data = await this.service.listReviewCycles();
    return { data };
  }

  @Post("review-cycles")
  @HttpCode(201)
  async createReviewCycle(@Body() dto: CreateReviewCycleDto) {
    const data = await this.service.createReviewCycle(dto);
    return { data };
  }

  @Post("review-cycles/:id/finalize")
  @HttpCode(200)
  async finalizeReviewCycle(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.finalizeReviewCycle(id);
    return { data };
  }

  @Post("roles/:id/review-cycle/:reviewCycleId")
  @HttpCode(200)
  async assignRoleToReviewCycle(@Param("id", new StrictUuidPipe()) id: string, @Param("reviewCycleId", new StrictUuidPipe({ field: "reviewCycleId" })) reviewCycleId: string) {
    const data = await this.service.assignRoleToReviewCycle(id, reviewCycleId);
    return { data };
  }
}
