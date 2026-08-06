import { Controller, Get } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AlumniService } from "./alumni.service";

/** HTTP only — no business logic. */
@Controller("people/alumni")
@Roles("org_admin", "hr_ops")
export class AlumniController {
  constructor(private readonly service: AlumniService) {}

  @Get()
  async list() {
    const data = await this.service.list();
    return { data };
  }
}
