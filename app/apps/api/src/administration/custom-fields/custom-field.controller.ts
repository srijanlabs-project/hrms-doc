import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../../auth/decorators/roles.decorator";
import { CustomFieldService } from "./custom-field.service";
import { CreateCustomFieldDefinitionDto } from "./dto/create-custom-field-definition.dto";
import { SetCustomFieldValueDto } from "./dto/set-custom-field-value.dto";
import { StrictUuidPipe, StrictStringPipe } from "../../common/pipes/strict-pipes";

/** "Dynamic fields MVP" catalog gap closure. HTTP only — no business logic. */
@Roles("org_admin", "hr_ops")
@Controller("administration/custom-fields")
export class CustomFieldController {
  constructor(private readonly service: CustomFieldService) {}

  /** Entity types custom fields and forms can attach to, plus those deliberately unsupported (with the reason). */
  @Get("entity-types")
  listEntityTypes() {
    return { data: this.service.listEntityTypes() };
  }

  @Post("definitions")
  @HttpCode(201)
  async createDefinition(@Body() dto: CreateCustomFieldDefinitionDto) {
    return { data: await this.service.createDefinition(dto) };
  }

  @Get("definitions")
  async listDefinitions(@Query("entityType", new StrictStringPipe({ field: "entityType", maxLength: 60 })) entityType: string) {
    return { data: await this.service.listDefinitions(entityType) };
  }

  @Post("records/:recordId/values")
  @HttpCode(200)
  async setValue(@Param("recordId", new StrictUuidPipe({ field: "recordId" })) recordId: string, @Body() dto: SetCustomFieldValueDto) {
    return { data: await this.service.setValue(recordId, dto) };
  }

  @Get("records/:recordId/values")
  async getValues(@Param("recordId", new StrictUuidPipe({ field: "recordId" })) recordId: string, @Query("entityType", new StrictStringPipe({ field: "entityType", maxLength: 60 })) entityType: string) {
    return { data: await this.service.getValuesForRecord(entityType, recordId) };
  }
}
