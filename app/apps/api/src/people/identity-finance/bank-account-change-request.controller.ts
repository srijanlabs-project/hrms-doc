import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { DecideBankAccountChangeRequestDto } from "./dto/decide-bank-account-change-request.dto";
import { IdentityFinanceService } from "./identity-finance.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin queue for the bank-account maker-checker workflow. */
@Roles("org_admin", "hr_ops")
@Controller("people/bank-account-change-requests")
export class BankAccountChangeRequestController {
  constructor(private readonly service: IdentityFinanceService) {}

  @Get("pending")
  async listPending() {
    const data = await this.service.listPendingBankAccountChangeRequests();
    return { data };
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideBankAccountChangeRequestDto) {
    const data = await this.service.decideBankAccountChangeRequest(id, "Approved", dto);
    return { data };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideBankAccountChangeRequestDto) {
    const data = await this.service.decideBankAccountChangeRequest(id, "Rejected", dto);
    return { data };
  }
}
