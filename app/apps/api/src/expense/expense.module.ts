import { Module } from "@nestjs/common";
import { ApprovalMatrixModule } from "../approval-matrix/approval-matrix.module";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../auth/delegation/delegation.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { DepartmentBudgetRepository } from "../mss/budget/department-budget.repository";
import { PeopleModule } from "../people/people.module";
import { WebhookModule } from "../webhook/webhook.module";
import { CorporateCardController } from "./corporate-card/corporate-card.controller";
import { CorporateCardRepository } from "./corporate-card/corporate-card.repository";
import { CorporateCardService } from "./corporate-card/corporate-card.service";
import { ExpenseClaimController } from "./expense-claim.controller";
import { ExpenseClaimRepository } from "./expense-claim.repository";
import { ExpenseClaimService } from "./expense-claim.service";
import { ExpensePolicyController } from "./expense-policy/expense-policy.controller";
import { ExpensePolicyRepository } from "./expense-policy/expense-policy.repository";
import { ExpensePolicyService } from "./expense-policy/expense-policy.service";
import { MileageRateController } from "./mileage/mileage-rate.controller";
import { MileageRateRepository } from "./mileage/mileage-rate.repository";
import { MileageRateService } from "./mileage/mileage-rate.service";
import { PerDiemClaimController } from "./per-diem/per-diem-claim.controller";
import { PerDiemClaimRepository } from "./per-diem/per-diem-claim.repository";
import { PerDiemPolicyController } from "./per-diem/per-diem-policy.controller";
import { PerDiemPolicyRepository } from "./per-diem/per-diem-policy.repository";
import { PerDiemService } from "./per-diem/per-diem.service";
import { ReimbursementBatchController } from "./reimbursement-batch/reimbursement-batch.controller";
import { ReimbursementBatchRepository } from "./reimbursement-batch/reimbursement-batch.repository";
import { ReimbursementBatchService } from "./reimbursement-batch/reimbursement-batch.service";

/** Expense Management, Wave 4 — docs/08-submodule-specifications/17-expense-management/01-expense-claims.md. */
@Module({
  imports: [AuthModule, DelegationModule, PeopleModule, NotificationsModule, WebhookModule, ApprovalMatrixModule],
  controllers: [
    ExpenseClaimController,
    PerDiemPolicyController,
    PerDiemClaimController,
    ExpensePolicyController,
    MileageRateController,
    ReimbursementBatchController,
    CorporateCardController,
  ],
  providers: [
    ExpenseClaimService,
    ExpenseClaimRepository,
    DepartmentBudgetRepository,
    PerDiemService,
    PerDiemPolicyRepository,
    PerDiemClaimRepository,
    ExpensePolicyService,
    ExpensePolicyRepository,
    MileageRateService,
    MileageRateRepository,
    ReimbursementBatchService,
    ReimbursementBatchRepository,
    CorporateCardService,
    CorporateCardRepository,
  ],
  exports: [ExpenseClaimRepository, ExpensePolicyRepository],
})
export class ExpenseModule {}
