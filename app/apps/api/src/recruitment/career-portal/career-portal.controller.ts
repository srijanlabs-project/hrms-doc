import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Public } from "../../auth/decorators/public.decorator";
import { CareerPortalService } from "./career-portal.service";
import { ApplyCareerPortalDto } from "./dto/apply-career-portal.dto";

/**
 * "Candidate/career portal" + "candidate application-status self-service"
 * catalog gap closures. HTTP only — no business logic. Every route is
 * @Public() — the only unauthenticated surface in Recruitment — and takes
 * tenantCode explicitly since there is no session to resolve it from.
 */
@Controller("careers")
export class CareerPortalController {
  constructor(private readonly service: CareerPortalService) {}

  @Public()
  @Get(":tenantCode/openings")
  async listOpenings(@Param("tenantCode") tenantCode: string) {
    const data = await this.service.listOpenPositions(tenantCode);
    return { data };
  }

  @Public()
  @Post("apply")
  @HttpCode(201)
  async apply(@Body() dto: ApplyCareerPortalDto) {
    const data = await this.service.apply(dto);
    return { data };
  }

  @Public()
  @Get("status")
  async status(@Query("tenantCode") tenantCode: string, @Query("email") email: string, @Query("requisitionId") requisitionId: string) {
    const data = await this.service.getStatus(tenantCode, email, requisitionId);
    return { data };
  }
}
