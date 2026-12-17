import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CustomFieldRepository } from "./custom-field.repository";
import type { CreateCustomFieldDefinitionDto } from "./dto/create-custom-field-definition.dto";
import type { SetCustomFieldValueDto } from "./dto/set-custom-field-value.dto";
import { CUSTOM_FIELD_ENTITY_LABELS, CUSTOM_FIELD_ENTITY_TYPES, UNSUPPORTED_ENTITY_TYPES, isCustomFieldEntityType } from "./custom-field-entity-types";

/**
 * "Dynamic fields" — a minimal custom-field framework (definition + value keyed
 * by entity type and record id). Supported entity types are listed in
 * custom-field-entity-types.ts (Employee, Candidate, Asset, Visitor,
 * ExpenseClaim); values are only accepted for records that exist.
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

  /** Supported entity types for the forms builder / custom-field screens, plus the ones deliberately not supported. */
  listEntityTypes() {
    return {
      supported: CUSTOM_FIELD_ENTITY_TYPES.map((entityType) => ({ entityType, label: CUSTOM_FIELD_ENTITY_LABELS[entityType] })),
      unsupported: UNSUPPORTED_ENTITY_TYPES,
    };
  }

  async listDefinitions(entityType: string) {
    const { tenantId } = this.requireAuthenticated();
    this.requireSupportedEntityType(entityType);
    return this.repository.findDefinitionsForEntity(tenantId, entityType);
  }

  async setValue(recordId: string, dto: SetCustomFieldValueDto) {
    const { tenantId } = this.requireAuthenticated();
    const definition = await this.repository.findDefinitionById(tenantId, dto.definitionId);
    if (!definition) {
      throw new NotFoundAppError("OBJ-CUSTOM-FIELD-DEFINITION", "Custom field definition not found.");
    }
    if (isCustomFieldEntityType(definition.entityType) && !(await this.repository.recordExists(tenantId, definition.entityType, recordId))) {
      throw new NotFoundAppError("OBJ-CUSTOM-FIELD-RECORD", `No ${definition.entityType} record found with this id.`);
    }
    return this.repository.upsertValue(tenantId, dto.definitionId, recordId, dto.value);
  }

  async getValuesForRecord(entityType: string, recordId: string) {
    const { tenantId } = this.requireAuthenticated();
    this.requireSupportedEntityType(entityType);
    return this.repository.findValuesForRecord(tenantId, entityType, recordId);
  }

  private requireSupportedEntityType(entityType: string): void {
    if (!isCustomFieldEntityType(entityType)) {
      const reason = UNSUPPORTED_ENTITY_TYPES.find((u) => u.entityType === entityType)?.reason;
      throw new ValidationAppError([
        { field: "entityType", code: "UNSUPPORTED_ENTITY_TYPE", message: reason ?? `Unsupported entity type. Supported: ${CUSTOM_FIELD_ENTITY_TYPES.join(", ")}.` },
      ]);
    }
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
