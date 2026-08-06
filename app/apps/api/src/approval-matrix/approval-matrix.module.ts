import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PeopleModule } from "../people/people.module";
import { ManagerChainService } from "../people/employee/manager-chain.service";
import { ApprovalMatrixRunnerService } from "./approval-matrix-runner.service";
import { ApprovalInstanceRepository } from "./instance/approval-instance.repository";
import { ApprovalMatrixRuleController } from "./rule/approval-matrix-rule.controller";
import { ApprovalMatrixRuleRepository } from "./rule/approval-matrix-rule.repository";
import { ApprovalMatrixRuleService } from "./rule/approval-matrix-rule.service";

/**
 * Foundation Phase 1 — generic approval-routing primitive. Leave and Expense
 * both import this module to reach ApprovalMatrixRunnerService rather than
 * duplicating manager-chain/role-resolution logic.
 */
@Module({
  imports: [AuthModule, PeopleModule],
  controllers: [ApprovalMatrixRuleController],
  providers: [
    ApprovalMatrixRuleRepository,
    ApprovalMatrixRuleService,
    ApprovalInstanceRepository,
    ApprovalMatrixRunnerService,
    ManagerChainService,
  ],
  exports: [ApprovalMatrixRunnerService, ApprovalInstanceRepository, ApprovalMatrixRuleRepository],
})
export class ApprovalMatrixModule {}
