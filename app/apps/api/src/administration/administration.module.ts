import { Module } from "@nestjs/common";
import { TenantBrandingController } from "./branding/tenant-branding.controller";
import { TenantBrandingRepository } from "./branding/tenant-branding.repository";
import { TenantBrandingService } from "./branding/tenant-branding.service";
import { CustomFieldController } from "./custom-fields/custom-field.controller";
import { CustomFieldRepository } from "./custom-fields/custom-field.repository";
import { CustomFieldService } from "./custom-fields/custom-field.service";
import { FormDefinitionController } from "./dynamic-forms/form-definition.controller";
import { FormDefinitionRepository } from "./dynamic-forms/form-definition.repository";
import { FormDefinitionService } from "./dynamic-forms/form-definition.service";
import { MasterDataController } from "./master-data/master-data.controller";
import { MasterDataRepository } from "./master-data/master-data.repository";
import { MasterDataService } from "./master-data/master-data.service";

/** Platform-level administration surfaces — tenant app-shell branding, a minimal dynamic-fields MVP, dynamic forms (field composition), and dynamic masters (generic lookup lists). */
@Module({
  controllers: [TenantBrandingController, CustomFieldController, FormDefinitionController, MasterDataController],
  providers: [
    TenantBrandingRepository,
    TenantBrandingService,
    CustomFieldRepository,
    CustomFieldService,
    FormDefinitionRepository,
    FormDefinitionService,
    MasterDataRepository,
    MasterDataService,
  ],
})
export class AdministrationModule {}
