import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddFormFieldPlacementDto } from "./dto/add-form-field-placement.dto";
import { CreateFormDefinitionDto } from "./dto/create-form-definition.dto";
import { ReorderFormFieldPlacementsDto } from "./dto/reorder-form-field-placements.dto";
import { UpdateFormDefinitionDto } from "./dto/update-form-definition.dto";
import { UpdateFormFieldPlacementDto } from "./dto/update-form-field-placement.dto";
import { FormDefinitionService } from "./form-definition.service";

/** "Dynamic forms" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin", "hr_ops")
@Controller("administration/form-definitions")
export class FormDefinitionController {
  constructor(private readonly service: FormDefinitionService) {}

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateFormDefinitionDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list(@Query("entityType") entityType: string) {
    return { data: await this.service.listForEntity(entityType) };
  }

  @Get(":id")
  async getById(@Param("id") id: string) {
    return { data: await this.service.getById(id) };
  }

  @Patch(":id")
  async update(@Param("id") id: string, @Body() dto: UpdateFormDefinitionDto) {
    return { data: await this.service.update(id, dto) };
  }

  @Post(":id/publish")
  @HttpCode(200)
  async publish(@Param("id") id: string) {
    return { data: await this.service.publish(id) };
  }

  @Post(":id/unpublish")
  @HttpCode(200)
  async unpublish(@Param("id") id: string) {
    return { data: await this.service.unpublish(id) };
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id") id: string) {
    await this.service.remove(id);
  }

  @Put(":id/placements/order")
  async reorderPlacements(@Param("id") id: string, @Body() dto: ReorderFormFieldPlacementsDto) {
    return { data: await this.service.reorderPlacements(id, dto.placementIds) };
  }

  @Patch(":id/placements/:placementId")
  async updatePlacement(@Param("id") id: string, @Param("placementId") placementId: string, @Body() dto: UpdateFormFieldPlacementDto) {
    return { data: await this.service.updatePlacement(id, placementId, dto) };
  }

  @Post(":id/placements")
  @HttpCode(201)
  async addPlacement(@Param("id") id: string, @Body() dto: AddFormFieldPlacementDto) {
    return { data: await this.service.addPlacement(id, dto) };
  }

  @Delete(":id/placements/:placementId")
  @HttpCode(204)
  async removePlacement(@Param("id") id: string, @Param("placementId") placementId: string) {
    await this.service.removePlacement(id, placementId);
  }
}
