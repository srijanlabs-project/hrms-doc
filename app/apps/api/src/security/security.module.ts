import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ComplianceModule } from "../compliance/compliance.module";
import { AbacRuleController } from "./abac/abac-rule.controller";
import { AbacRuleRepository } from "./abac/abac-rule.repository";
import { AbacRuleService } from "./abac/abac-rule.service";
import { AccessReviewController } from "./access-review/access-review.controller";
import { AccessReviewRepository } from "./access-review/access-review.repository";
import { AccessReviewService } from "./access-review/access-review.service";
import { ComplianceOverviewController } from "./compliance-overview/compliance-overview.controller";
import { ComplianceOverviewService } from "./compliance-overview/compliance-overview.service";
import { ConsentModule } from "./consent/consent.module";
import { RoleCatalogController } from "./role-catalog/role-catalog.controller";
import { RoleCatalogRepository } from "./role-catalog/role-catalog.repository";
import { RoleCatalogService } from "./role-catalog/role-catalog.service";

/**
 * W0·E29 Security and Governance. AuthModule import gives AccessReviewService
 * the AuthRepository it needs to kill sessions on revoke. ComplianceModule
 * and ConsentModule feed the compliance-overview rollup (see
 * ComplianceOverviewService's doc comment for why it's a rollup, not a new
 * generic monitoring engine). Segregation of duties is now real — see
 * platform/security/segregation-of-duties.ts, wired into Leave/Expense
 * decide(). The role model is still 4 coarse strings enforced by RolesGuard;
 * RoleCatalog (role-catalog/) adds a governed reference catalog of what each
 * role/permission is supposed to mean, additive documentation layered on
 * top — not a fine-grained enforcement engine (see its own doc comment).
 */
@Module({
  imports: [AuthModule, ComplianceModule, ConsentModule],
  controllers: [AccessReviewController, ComplianceOverviewController, RoleCatalogController, AbacRuleController],
  providers: [
    AccessReviewService,
    AccessReviewRepository,
    ComplianceOverviewService,
    RoleCatalogService,
    RoleCatalogRepository,
    AbacRuleService,
    AbacRuleRepository,
  ],
  exports: [AccessReviewService],
})
export class SecurityModule {}
