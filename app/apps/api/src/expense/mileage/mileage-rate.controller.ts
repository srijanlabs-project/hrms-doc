import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { SetMileageRateDto } from "./dto/set-mileage-rate.dto";
import { MileageRateService } from "./mileage-rate.service";

/** HTTP only — no business logic. */
@Controller("expense/mileage-rates")
export class MileageRateController {
  constructor(private readonly service: MileageRateService) {}

  @Get()
  async list() {
    return { data: await this.service.list() };
  }

  @Post()
  @HttpCode(201)
  @Roles("org_admin", "hr_ops")
  async set(@Body() dto: SetMileageRateDto) {
    return { data: await this.service.set(dto) };
  }
}
