import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateMasterDataOptionDto } from "./dto/create-master-data-option.dto";
import { CreateMasterDataSetDto } from "./dto/create-master-data-set.dto";
import { MasterDataService } from "./master-data.service";

/** "Dynamic masters" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin", "hr_ops")
@Controller("administration/master-data")
export class MasterDataController {
  constructor(private readonly service: MasterDataService) {}

  @Post("sets")
  @HttpCode(201)
  async createSet(@Body() dto: CreateMasterDataSetDto) {
    return { data: await this.service.createSet(dto) };
  }

  @Get("sets")
  async listSets() {
    return { data: await this.service.listSets() };
  }

  @Get("sets/:key")
  async getSetByKey(@Param("key") key: string) {
    return { data: await this.service.getSetByKey(key) };
  }

  @Post("sets/:id/options")
  @HttpCode(201)
  async addOption(@Param("id") id: string, @Body() dto: CreateMasterDataOptionDto) {
    return { data: await this.service.addOption(id, dto) };
  }

  @Delete("sets/:id/options/:optionId")
  @HttpCode(204)
  async removeOption(@Param("id") id: string, @Param("optionId") optionId: string) {
    await this.service.removeOption(id, optionId);
  }
}
