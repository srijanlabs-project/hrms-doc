import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CustomFieldService } from "./custom-field.service";
import { CreateCustomFieldDefinitionDto } from "./dto/create-custom-field-definition.dto";
import { SetCustomFieldValueDto } from "./dto/set-custom-field-value.dto";

/** "Dynamic fields MVP" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin", "hr_ops")
@Controller("administration/custom-fields")
export class CustomFieldController {
  constructor(private readonly service: CustomFieldService) {}

  @Post("definitions")
  @HttpCode(201)
  async createDefinition(@Body() dto: CreateCustomFieldDefinitionDto) {
    return { data: await this.service.createDefinition(dto) };
  }

  @Get("definitions")
  async listDefinitions(@Query("entityType") entityType: string) {
    return { data: await this.service.listDefinitions(entityType) };
  }

  @Post("records/:recordId/values")
  @HttpCode(200)
  async setValue(@Param("recordId") recordId: string, @Body() dto: SetCustomFieldValueDto) {
    return { data: await this.service.setValue(recordId, dto) };
  }

  @Get("records/:recordId/values")
  async getValues(@Param("recordId") recordId: string, @Query("entityType") entityType: string) {
    return { data: await this.service.getValuesForRecord(entityType, recordId) };
  }
}
