import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { DecideIdentityDocumentChangeRequestDto } from "./dto/decide-identity-document-change-request.dto";
import { IdentityFinanceService } from "./identity-finance.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin queue for the identity-document maker-checker workflow. */
@Roles("org_admin", "hr_ops")
@Controller("people/identity-document-change-requests")
export class IdentityDocumentChangeRequestController {
  constructor(private readonly service: IdentityFinanceService) {}

  @Get("pending")
  async listPending() {
    const data = await this.service.listPendingIdentityDocumentChangeRequests();
    return { data };
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideIdentityDocumentChangeRequestDto) {
    const data = await this.service.decideIdentityDocumentChangeRequest(id, "Approved", dto);
    return { data };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: DecideIdentityDocumentChangeRequestDto) {
    const data = await this.service.decideIdentityDocumentChangeRequest(id, "Rejected", dto);
    return { data };
  }
}
