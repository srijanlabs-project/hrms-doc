import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AgencyPlacementService } from "./agency-placement.service";
import { CreateAgencyPlacementDto } from "./dto/create-agency-placement.dto";

/** HTTP only — no business logic. "Agency management as a distinct entity" catalog gap closure. */
@Roles("org_admin", "hr_ops")
@Controller("contractor/agency-placements")
export class AgencyPlacementController {
  constructor(private readonly service: AgencyPlacementService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateAgencyPlacementDto) {
    const data = await this.service.create(dto);
    return { data };
  }

  @Get()
  async listAll(@Query("vendorId", new StrictUuidPipe({ optional: true, field: "vendorId" })) vendorId?: string) {
    const data = await this.service.listAll(vendorId);
    return { data };
  }

  @Post(":id/end")
  @HttpCode(200)
  async end(@Param("id", new StrictUuidPipe()) id: string) {
    const data = await this.service.end(id);
    return { data };
  }
}
