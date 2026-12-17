import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CustomFieldRepository } from "./custom-field.repository";
import type { CreateCustomFieldDefinitionDto } from "./dto/create-custom-field-definition.dto";
import type { SetCustomFieldValueDto } from "./dto/set-custom-field-value.dto";

/**
 * "Dynamic fields MVP" catalog gap closure — a minimal custom-field
 * framework scoped to one pilot entity (Employee) rather than the spec's
 * full dynamic-forms/dynamic-masters rebuild. Proves the definition+value
 * pattern; extending entityType to other models is a follow-up.
 */
@Injectable()
export class CustomFieldService {
  constructor(
    private readonly repository: CustomFieldRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async createDefinition(dto: CreateCustomFieldDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    const existing = await this.repository.findDefinitionsForEntity(tenantId, dto.entityType);
    if (existing.some((d) => d.fieldKey === dto.fieldKey)) {
      throw new ValidationAppError([{ field: "fieldKey", code: "DUPLICATE", message: "A field with this key already exists." }]);
    }
    if (dto.fieldType === "Select" && (dto.options ?? []).length === 0) {
      throw new ValidationAppError([{ field: "options", code: "REQUIRED", message: "A Select field needs at least one option." }]);
    }
    return this.repository.createDefinition(tenantId, { ...dto, options: dto.options ?? [] });
  }

  async listDefinitions(entityType: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findDefinitionsForEntity(tenantId, entityType);
  }

  async setValue(recordId: string, dto: SetCustomFieldValueDto) {
    const { tenantId } = this.requireAuthenticated();
    const definition = await this.repository.findDefinitionById(tenantId, dto.definitionId);
    if (!definition) {
      throw new NotFoundAppError("OBJ-CUSTOM-FIELD-DEFINITION", "Custom field definition not found.");
    }
    return this.repository.upsertValue(tenantId, dto.definitionId, recordId, dto.value);
  }

  async getValuesForRecord(entityType: string, recordId: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findValuesForRecord(tenantId, entityType, recordId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
