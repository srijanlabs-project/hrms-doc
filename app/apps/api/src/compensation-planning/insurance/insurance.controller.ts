import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateInsuranceClaimDto } from "./dto/create-insurance-claim.dto";
import { CreateInsurancePolicyDto } from "./dto/create-insurance-policy.dto";
import { UpdateInsuranceClaimDto } from "./dto/update-insurance-claim.dto";
import { InsuranceService } from "./insurance.service";

/** HTTP only — no business logic. */
@Controller("compensation-planning/insurance")
export class InsuranceController {
  constructor(private readonly service: InsuranceService) {}

  @Post("policies")
  @HttpCode(201)
  @Roles("org_admin", "hr_ops")
  async createPolicy(@Body() dto: CreateInsurancePolicyDto) {
    return { data: await this.service.createPolicy(dto) };
  }

  @Get("policies")
  @Roles("org_admin", "hr_ops")
  async listPolicies() {
    return { data: await this.service.listPolicies() };
  }

  @Post("policies/:policyId/enrollments/:employeeId")
  @HttpCode(201)
  @Roles("org_admin", "hr_ops")
  async enroll(@Param("policyId", new StrictUuidPipe({ field: "policyId" })) policyId: string, @Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string) {
    return { data: await this.service.enroll(policyId, employeeId) };
  }

  @Post("policies/:policyId/enrollments/:employeeId/not-covered")
  @HttpCode(200)
  @Roles("org_admin", "hr_ops")
  async markNotCovered(
    @Param("policyId", new StrictUuidPipe({ field: "policyId" })) policyId: string,
    @Param("employeeId", new StrictUuidPipe({ field: "employeeId" })) employeeId: string,
  ) {
    return { data: await this.service.markNotCovered(policyId, employeeId) };
  }

  @Get("policies/:policyId/enrollments")
  @Roles("org_admin", "hr_ops")
  async listEnrollmentsForPolicy(@Param("policyId", new StrictUuidPipe({ field: "policyId" })) policyId: string) {
    return { data: await this.service.listEnrollmentsForPolicy(policyId) };
  }

  @Get("enrollments/mine")
  async listMyEnrollments() {
    return { data: await this.service.listMyEnrollments() };
  }

  @Post("enrollments/:id/e-card")
  @HttpCode(201)
  async generateECard(@Param("id", new StrictUuidPipe()) id: string) {
    return { data: await this.service.generateECard(id) };
  }

  @Post("claims")
  @HttpCode(201)
  async fileMyClaim(@Body() dto: CreateInsuranceClaimDto) {
    return { data: await this.service.fileMyClaim(dto) };
  }

  @Get("claims/mine")
  async listMyClaims() {
    return { data: await this.service.listMyClaims() };
  }

  @Get("claims")
  @Roles("org_admin", "hr_ops")
  async listAllClaims() {
    return { data: await this.service.listAllClaims() };
  }

  @Put("claims/:id")
  @HttpCode(200)
  @Roles("org_admin", "hr_ops")
  async updateClaimStatus(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateInsuranceClaimDto) {
    return { data: await this.service.updateClaimStatus(id, dto) };
  }
}
