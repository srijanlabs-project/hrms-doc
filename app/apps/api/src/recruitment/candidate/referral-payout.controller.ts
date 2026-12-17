import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateReferralPayoutDto } from "./dto/create-referral-payout.dto";
import { ReferralPayoutService } from "./referral-payout.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin queue: mark referrals eligible for a bonus, then paid. */
@Controller("recruitment/referral-payouts")
@Roles("org_admin", "hr_ops")
export class ReferralPayoutController {
  constructor(private readonly service: ReferralPayoutService) {}

  @Get("eligible-candidates")
  async listEligibleCandidates() {
    const data = await this.service.listEligibleCandidates();
    return { data };
  }

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateReferralPayoutDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Post(":id/mark-paid")
  @HttpCode(200)
  async markPaid(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.markPaid(id);
    return { data };
  }
}
