import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../../platform/errors/errors";
import { CUSTOM_FIELD_ENTITY_TYPES, isCustomFieldEntityType } from "../custom-fields/custom-field-entity-types";
import { CustomFieldRepository } from "../custom-fields/custom-field.repository";
import type { AddFormFieldPlacementDto } from "./dto/add-form-field-placement.dto";
import type { CreateFormDefinitionDto } from "./dto/create-form-definition.dto";
import type { UpdateFormDefinitionDto } from "./dto/update-form-definition.dto";
import type { UpdateFormFieldPlacementDto } from "./dto/update-form-field-placement.dto";
import { FormDefinitionRepository } from "./form-definition.repository";

/**
 * "Dynamic forms" catalog gap closure — composes existing
 * CustomFieldDefinition rows (Administration > Custom fields) into an
 * ordered, sectioned form schema. Zero changes to CustomFieldDefinition/
 * Value; this is a pure composition layer on top.
 */
@Injectable()
export class FormDefinitionService {
  constructor(
    private readonly repository: FormDefinitionRepository,
    private readonly customFieldRepository: CustomFieldRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async create(dto: CreateFormDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    this.requireSupportedEntityType(dto.entityType);
    return this.repository.create(tenantId, dto);
  }

  async listForEntity(entityType: string) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findForEntity(tenantId, entityType);
  }

  async getById(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const form = await this.repository.findById(tenantId, id);
    if (!form) {
      throw new NotFoundAppError("OBJ-FORM-DEFINITION", "Form definition not found.");
    }
    return form;
  }

  async addPlacement(formDefinitionId: string, dto: AddFormFieldPlacementDto) {
    const { tenantId } = this.requireAuthenticated();
    const form = await this.requireDraft(formDefinitionId);
    const field = await this.customFieldRepository.findDefinitionById(tenantId, dto.customFieldDefinitionId);
    if (!field) {
      throw new NotFoundAppError("OBJ-CUSTOM-FIELD-DEFINITION", "Custom field definition not found.");
    }
    if (field.entityType !== form.entityType) {
      throw new ValidationAppError([
        { field: "customFieldDefinitionId", code: "ENTITY_MISMATCH", message: `This field belongs to ${field.entityType}; the form is for ${form.entityType}.` },
      ]);
    }
    if (await this.repository.findPlacement(tenantId, formDefinitionId, dto.customFieldDefinitionId)) {
      throw new ValidationAppError([
        { field: "customFieldDefinitionId", code: "DUPLICATE", message: "This field is already on the form." },
      ]);
    }
    return this.repository.addPlacement(tenantId, formDefinitionId, dto);
  }

  async publish(id: string) {
    const form = await this.getById(id);
    if (form.status === "Published") return form;
    if (form.placements.length === 0) {
      throw new ValidationAppError([{ field: "placements", code: "EMPTY_FORM", message: "Add at least one field before publishing." }]);
    }
    return this.repository.setStatus(this.requireAuthenticated().tenantId, id, "Published");
  }

  async unpublish(id: string) {
    const form = await this.getById(id);
    if (form.status === "Draft") return form;
    return this.repository.setStatus(this.requireAuthenticated().tenantId, id, "Draft");
  }

  private requireSupportedEntityType(entityType: string): void {
    if (!isCustomFieldEntityType(entityType)) {
      throw new ValidationAppError([
        { field: "entityType", code: "UNSUPPORTED_ENTITY_TYPE", message: `Forms are supported for: ${CUSTOM_FIELD_ENTITY_TYPES.join(", ")}.` },
      ]);
    }
  }

  /** A published form's field list is frozen so consumers never see it change underneath them. */
  private async requireDraft(formDefinitionId: string) {
    const form = await this.getById(formDefinitionId);
    if (form.status === "Published") {
      throw new ValidationAppError([{ field: "status", code: "PUBLISHED", message: "This form is published. Unpublish it before changing its fields." }]);
    }
    return form;
  }

  async update(id: string, dto: UpdateFormDefinitionDto) {
    const { tenantId } = this.requireAuthenticated();
    const form = await this.repository.findById(tenantId, id);
    if (!form) {
      throw new NotFoundAppError("OBJ-FORM-DEFINITION", "Form definition not found.");
    }
    return this.repository.update(tenantId, id, dto);
  }

  async remove(id: string) {
    const { tenantId } = this.requireAuthenticated();
    const form = await this.repository.findById(tenantId, id);
    if (!form) {
      throw new NotFoundAppError("OBJ-FORM-DEFINITION", "Form definition not found.");
    }
    await this.repository.remove(tenantId, id);
  }

  async updatePlacement(formDefinitionId: string, placementId: string, dto: UpdateFormFieldPlacementDto) {
    const { tenantId } = this.requireAuthenticated();
    await this.requireDraft(formDefinitionId);
    const placement = await this.repository.updatePlacement(tenantId, formDefinitionId, placementId, dto);
    if (!placement) {
      throw new NotFoundAppError("OBJ-FORM-FIELD-PLACEMENT", "Form field placement not found.");
    }
    return placement;
  }

  async reorderPlacements(formDefinitionId: string, placementIds: string[]) {
    const { tenantId } = this.requireAuthenticated();
    const form = await this.requireDraft(formDefinitionId);
    const existing = new Set(form.placements.map((p) => p.id));
    if (placementIds.length !== existing.size || !placementIds.every((id) => existing.has(id))) {
      throw new ValidationAppError([
        { field: "placementIds", code: "MISMATCH", message: "The list must contain every field currently on the form, exactly once." },
      ]);
    }
    await this.repository.reorderPlacements(tenantId, formDefinitionId, placementIds);
    return this.getById(formDefinitionId);
  }

  async removePlacement(formDefinitionId: string, placementId: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.requireDraft(formDefinitionId);
    await this.repository.removePlacement(tenantId, formDefinitionId, placementId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
