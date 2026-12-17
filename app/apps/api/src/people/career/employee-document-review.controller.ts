import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CareerService } from "./career.service";
import { RejectEmployeeDocumentDto } from "./dto/reject-employee-document.dto";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. Admin review queue for employee document verification. */
@Roles("org_admin", "hr_ops")
@Controller("people/employee-documents")
export class EmployeeDocumentReviewController {
  constructor(private readonly service: CareerService) {}

  @Get("pending")
  async listPending() {
    const data = await this.service.listPendingDocuments();
    return { data };
  }

  @Post(":id/verify")
  @HttpCode(200)
  async verify(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.verifyDocument(id);
    return { data };
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: RejectEmployeeDocumentDto) {
    const data = await this.service.rejectDocument(id, dto.reviewNote);
    return { data };
  }
}
