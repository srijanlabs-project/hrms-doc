import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { Public } from "../../auth/decorators/public.decorator";
import { assertWithinLimit, rateLimitingDisabled } from "../../platform/rate-limit/attempt-limiter";
import { CareerPortalService } from "./career-portal.service";
import { CareerStatusQueryDto } from "./dto/career-status-query.dto";
import { ApplyCareerPortalDto } from "./dto/apply-career-portal.dto";

/**
 * "Candidate/career portal" + "candidate application-status self-service"
 * catalog gap closures. HTTP only — no business logic. Every route is
 * @Public() — the only unauthenticated surface in Recruitment — and takes
 * tenantCode explicitly since there is no session to resolve it from.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Unauthenticated endpoints: bound per-IP volume (req.ip honours the configured trust-proxy hop count). */
function limit(req: Request, bucket: string, max: number, windowMs: number): void {
  if (rateLimitingDisabled()) return;
  assertWithinLimit(`careers:${bucket}:${req.ip ?? "unknown"}`, max, windowMs);
}

@Controller("careers")
export class CareerPortalController {
  constructor(private readonly service: CareerPortalService) {}

  @Public()
  @Get(":tenantCode/openings")
  async listOpenings(@Param("tenantCode") tenantCode: string, @Req() req: Request) {
    limit(req, "openings", 60, MINUTE);
    const data = await this.service.listOpenPositions(tenantCode);
    return { data };
  }

  @Public()
  @Post("apply")
  @HttpCode(201)
  async apply(@Body() dto: ApplyCareerPortalDto, @Req() req: Request) {
    limit(req, "apply", 5, HOUR);
    const data = await this.service.apply(dto);
    return { data };
  }

  @Public()
  @Get("status")
  async status(@Query() query: CareerStatusQueryDto, @Req() req: Request) {
    limit(req, "status", 10, MINUTE);
    const data = await this.service.getStatus(query.tenantCode, query.email, query.requisitionId);
    return { data };
  }
}
