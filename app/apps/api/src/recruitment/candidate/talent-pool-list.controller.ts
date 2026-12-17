import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { ListTalentPoolQueryDto } from "./dto/list-talent-pool-query.dto";
import { TalentPoolService } from "./talent-pool.service";

/** HTTP only — no business logic. The pool page's read side; per-candidate tag writes live in TalentPoolController. */
@Controller("recruitment/talent-pool")
@Roles("org_admin", "hr_ops")
export class TalentPoolListController {
  constructor(private readonly service: TalentPoolService) {}

  @Get()
  async list(@Query() query: ListTalentPoolQueryDto) {
    const data = await this.service.listPool(query.tag);
    return { data };
  }

  @Get("tags")
  async tags() {
    const data = await this.service.listPoolTags();
    return { data };
  }
}
