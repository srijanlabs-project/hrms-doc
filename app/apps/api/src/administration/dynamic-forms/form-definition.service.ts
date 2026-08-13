import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import { CustomFieldRepository } from "../custom-fields/custom-field.repository";
import type { AddFormFieldPlacementDto } from "./dto/add-form-field-placement.dto";
import type { CreateFormDefinitionDto } from "./dto/create-form-definition.dto";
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
    const form = await this.repository.findById(tenantId, formDefinitionId);
    if (!form) {
      throw new NotFoundAppError("OBJ-FORM-DEFINITION", "Form definition not found.");
    }
    const field = await this.customFieldRepository.findDefinitionById(tenantId, dto.customFieldDefinitionId);
    if (!field) {
      throw new NotFoundAppError("OBJ-CUSTOM-FIELD-DEFINITION", "Custom field definition not found.");
    }
    return this.repository.addPlacement(tenantId, formDefinitionId, dto);
  }

  async removePlacement(formDefinitionId: string, placementId: string) {
    const { tenantId } = this.requireAuthenticated();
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
