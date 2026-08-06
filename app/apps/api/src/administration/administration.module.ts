import { Module } from "@nestjs/common";
import { TenantBrandingController } from "./branding/tenant-branding.controller";
import { TenantBrandingRepository } from "./branding/tenant-branding.repository";
import { TenantBrandingService } from "./branding/tenant-branding.service";
import { CustomFieldController } from "./custom-fields/custom-field.controller";
import { CustomFieldRepository } from "./custom-fields/custom-field.repository";
import { CustomFieldService } from "./custom-fields/custom-field.service";

/** Platform-level administration surfaces — tenant app-shell branding, and a minimal dynamic-fields MVP ("Dynamic fields" catalog gap closure). */
@Module({
  controllers: [TenantBrandingController, CustomFieldController],
  providers: [TenantBrandingRepository, TenantBrandingService, CustomFieldRepository, CustomFieldService],
})
export class AdministrationModule {}
