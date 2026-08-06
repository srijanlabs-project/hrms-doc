import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { OrgModule } from "../org/org.module";
import { DependentRepository } from "../people/dependent/dependent.repository";
import { DocumentGenerationModule } from "../platform/document-generation/document-generation.module";
import { PayComponentRepository } from "../payroll/pay-component/pay-component.repository";
import { PayrollModule } from "../payroll/payroll.module";
import { PeopleModule } from "../people/people.module";
import { BenefitsController } from "./benefits/benefits.controller";
import { BenefitsEnrollmentWindowRepository } from "./benefits/benefits-enrollment-window.repository";
import { BenefitsRepository } from "./benefits/benefits.repository";
import { BenefitsService } from "./benefits/benefits.service";
import { LifeEventRepository } from "./benefits/life-event.repository";
import { CycleController } from "./cycle/cycle.controller";
import { CycleRepository } from "./cycle/cycle.repository";
import { CycleService } from "./cycle/cycle.service";
import { EsopController } from "./esop/esop.controller";
import { EsopRepository } from "./esop/esop.repository";
import { EsopService } from "./esop/esop.service";
import { InsuranceController } from "./insurance/insurance.controller";
import { InsuranceRepository } from "./insurance/insurance.repository";
import { InsuranceService } from "./insurance/insurance.service";
import { ItemController } from "./item/item.controller";
import { ItemRepository } from "./item/item.repository";
import { ItemService } from "./item/item.service";
import { PayoutCycleController } from "./payout-plan/payout-cycle.controller";
import { PayoutCycleRepository } from "./payout-plan/payout-cycle.repository";
import { PayoutCycleService } from "./payout-plan/payout-cycle.service";
import { PayoutItemController } from "./payout-plan/payout-item.controller";
import { PayoutItemRepository } from "./payout-plan/payout-item.repository";
import { PayoutItemService } from "./payout-plan/payout-item.service";
import { TpaProviderController } from "./insurance/tpa-provider.controller";
import { TpaProviderRepository } from "./insurance/tpa-provider.repository";
import { TpaProviderService } from "./insurance/tpa-provider.service";

/** Compensation Planning, Phase 7 — docs/08-submodule-specifications/14-compensation-and-benefits/, deepened per Wave 3 E14. */
@Module({
  imports: [AuthModule, PeopleModule, PayrollModule, OrgModule, DocumentGenerationModule],
  controllers: [
    CycleController,
    ItemController,
    BenefitsController,
    PayoutCycleController,
    PayoutItemController,
    EsopController,
    InsuranceController,
    TpaProviderController,
  ],
  providers: [
    CycleService,
    CycleRepository,
    ItemService,
    ItemRepository,
    BenefitsService,
    BenefitsRepository,
    BenefitsEnrollmentWindowRepository,
    LifeEventRepository,
    PayComponentRepository,
    PayoutCycleService,
    PayoutCycleRepository,
    PayoutItemService,
    PayoutItemRepository,
    EsopService,
    EsopRepository,
    InsuranceService,
    InsuranceRepository,
    TpaProviderService,
    TpaProviderRepository,
    DependentRepository,
  ],
})
export class CompensationPlanningModule {}
