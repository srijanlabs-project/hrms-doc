import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, NotFoundAppError } from "../../platform/errors/errors";
import type { CreateMasterDataOptionDto } from "./dto/create-master-data-option.dto";
import type { CreateMasterDataSetDto } from "./dto/create-master-data-set.dto";
import { MasterDataRepository } from "./master-data.repository";

/**
 * "Dynamic masters" catalog gap closure — a generic admin-defined reference/
 * lookup list, distinct from a custom field on one entity
 * (CustomFieldDefinition) and deliberately NOT a retrofit of purpose-built
 * tables like Designation/Grade, which stay as-is.
 */
@Injectable()
export class MasterDataService {
  constructor(
    private readonly repository: MasterDataRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  async createSet(dto: CreateMasterDataSetDto) {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.createSet(tenantId, dto);
  }

  async listSets() {
    const { tenantId } = this.requireAuthenticated();
    return this.repository.findAllSets(tenantId);
  }

  async getSetByKey(key: string) {
    const { tenantId } = this.requireAuthenticated();
    const set = await this.repository.findSetByKey(tenantId, key);
    if (!set) {
      throw new NotFoundAppError("OBJ-MASTER-DATA-SET", "Master data set not found.");
    }
    return set;
  }

  async addOption(masterDataSetId: string, dto: CreateMasterDataOptionDto) {
    const { tenantId } = this.requireAuthenticated();
    const set = await this.repository.findSetById(tenantId, masterDataSetId);
    if (!set) {
      throw new NotFoundAppError("OBJ-MASTER-DATA-SET", "Master data set not found.");
    }
    return this.repository.addOption(tenantId, masterDataSetId, dto);
  }

  async removeOption(masterDataSetId: string, optionId: string) {
    const { tenantId } = this.requireAuthenticated();
    await this.repository.removeOption(tenantId, masterDataSetId, optionId);
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
