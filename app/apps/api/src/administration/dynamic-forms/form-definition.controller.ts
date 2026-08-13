import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { AddFormFieldPlacementDto } from "./dto/add-form-field-placement.dto";
import { CreateFormDefinitionDto } from "./dto/create-form-definition.dto";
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
