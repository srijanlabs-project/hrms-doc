import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateTalentPoolTagDto } from "./dto/create-talent-pool-tag.dto";
import { TalentPoolService } from "./talent-pool.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

/** HTTP only — no business logic. "Talent pool" catalog gap closure — see TalentPoolTag's schema comment. */
@Controller("recruitment/candidates/:candidateId/pool-tags")
@Roles("org_admin", "hr_ops")
export class TalentPoolController {
  constructor(private readonly service: TalentPoolService) {}

  @Get()
  async list(@Param("candidateId", new StrictUuidPipe({ field: "candidateId" })) candidateId: string) {
    const data = await this.service.listTags(candidateId);
    return { data };
  }

  @Post()
  @HttpCode(201)
  async add(@Param("candidateId", new StrictUuidPipe({ field: "candidateId" })) candidateId: string, @Body() dto: CreateTalentPoolTagDto) {
    const data = await this.service.addTag(candidateId, dto);
    return { data };
  }

  @Delete(":tagId")
  @HttpCode(200)
  async remove(@Param("candidateId", new StrictUuidPipe({ field: "candidateId" })) candidateId: string, @Param("tagId", new StrictUuidPipe({ field: "tagId" })) tagId: string) {
    const data = await this.service.removeTag(candidateId, tagId);
    return { data };
  }
}
