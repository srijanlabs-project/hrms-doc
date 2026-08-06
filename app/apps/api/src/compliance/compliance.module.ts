import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { CompensationRepository } from "../payroll/compensation/compensation.repository";
import { EmployeeRepository } from "../people/employee/employee.repository";
import { PersonalDetailRepository } from "../people/personal-detail/personal-detail.repository";
import { ComplianceController } from "./compliance.controller";
import { ComplianceRepository } from "./compliance.repository";
import { ComplianceCalendarService } from "./compliance.service";
import { StatutoryComplianceController } from "./statutory-compliance.controller";
import { StatutoryComplianceRepository } from "./statutory-compliance.repository";
import { StatutoryComplianceService } from "./statutory-compliance.service";
import { StatutorySlabRepository } from "./statutory-slab.repository";
import { StatutoryLicenseController } from "./statutory-license.controller";
import { StatutoryLicenseRepository } from "./statutory-license.repository";
import { StatutoryLicenseService } from "./statutory-license.service";

/**
 * Wave 2 W2·E10 Statutory and Compliance deepening — docs/08-submodule-specifications/10-statutory-and-compliance/05-compliance-calendar.md.
 * Gratuity, statutory bonus, minimum wages, and labour welfare fund are now
 * real computed checks (StatutoryComplianceService) riding existing
 * employee/compensation data — gratuity itself lives in FnfService since it
 * is per-employee-on-exit, not a tenant-wide periodic figure. Shops and
 * establishment / factory compliance are physical-premises license/renewal
 * tracking with no computable formula (no automatic due-date derivation),
 * so they stay manually-tracked — but ShopsAndEstablishment/Factory/
 * CountrySpecific are now first-class ComplianceObligation categories
 * (create-obligation.dto.ts) rather than blending into the generic "Custom"
 * bucket, so they show up distinctly in compliance dashboards/filters.
 */
@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [ComplianceController, StatutoryComplianceController, StatutoryLicenseController],
  providers: [
    ComplianceCalendarService,
    ComplianceRepository,
    StatutoryComplianceService,
    StatutoryComplianceRepository,
    EmployeeRepository,
    CompensationRepository,
    PersonalDetailRepository,
    StatutorySlabRepository,
    StatutoryLicenseService,
    StatutoryLicenseRepository,
  ],
  exports: [ComplianceCalendarService],
})
export class ComplianceModule {}
