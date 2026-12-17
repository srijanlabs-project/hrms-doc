import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CreateMasterDataOptionDto } from "./dto/create-master-data-option.dto";
import { CreateMasterDataSetDto } from "./dto/create-master-data-set.dto";
import { UpdateMasterDataOptionDto } from "./dto/update-master-data-option.dto";
import { UpdateMasterDataSetDto } from "./dto/update-master-data-set.dto";
import { MasterDataService } from "./master-data.service";
import { StrictUuidPipe } from "../../common/pipes/strict-pipes";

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

  @Patch("sets/:id")
  async updateSet(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: UpdateMasterDataSetDto) {
    return { data: await this.service.updateSet(id, dto) };
  }

  @Delete("sets/:id")
  @HttpCode(204)
  async deleteSet(@Param("id", new StrictUuidPipe()) id: string) {
    await this.service.deleteSet(id);
  }

  @Patch("sets/:id/options/:optionId")
  async updateOption(@Param("id", new StrictUuidPipe()) id: string, @Param("optionId", new StrictUuidPipe({ field: "optionId" })) optionId: string, @Body() dto: UpdateMasterDataOptionDto) {
    return { data: await this.service.updateOption(id, optionId, dto) };
  }

  @Post("sets/:id/options")
  @HttpCode(201)
  async addOption(@Param("id", new StrictUuidPipe()) id: string, @Body() dto: CreateMasterDataOptionDto) {
    return { data: await this.service.addOption(id, dto) };
  }

  @Delete("sets/:id/options/:optionId")
  @HttpCode(204)
  async removeOption(@Param("id", new StrictUuidPipe()) id: string, @Param("optionId", new StrictUuidPipe({ field: "optionId" })) optionId: string) {
    await this.service.removeOption(id, optionId);
  }
}
