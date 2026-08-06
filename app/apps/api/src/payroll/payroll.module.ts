import { Module } from "@nestjs/common";
import { AttendanceModule } from "../attendance/attendance.module";
import { AuthModule } from "../auth/auth.module";
import { LeaveModule } from "../leave/leave.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { OrgModule } from "../org/org.module";
import { DocumentGenerationModule } from "../platform/document-generation/document-generation.module";
import { PdfModule } from "../platform/pdf/pdf.module";
import { IdentityFinanceRepository } from "../people/identity-finance/identity-finance.repository";
import { StatutoryComplianceRepository } from "../compliance/statutory-compliance.repository";
import { TaxReportController } from "./tax-report/tax-report.controller";
import { TaxReportService } from "./tax-report/tax-report.service";
import { PriorEmploymentIncomeController } from "./prior-employment/prior-employment-income.controller";
import { PriorEmploymentIncomeRepository } from "./prior-employment/prior-employment-income.repository";
import { PriorEmploymentIncomeService } from "./prior-employment/prior-employment-income.service";
import { PeopleModule } from "../people/people.module";
import { EncryptionService } from "../platform/security/encryption.service";
import { ArrearController } from "./arrear/arrear.controller";
import { ArrearRepository } from "./arrear/arrear.repository";
import { ArrearService } from "./arrear/arrear.service";
import { CompensationController } from "./compensation/compensation.controller";
import { CompensationRepository } from "./compensation/compensation.repository";
import { CompensationService } from "./compensation/compensation.service";
import { CtcComponentDefinitionController } from "./compensation/ctc-component-definition.controller";
import { CtcComponentDefinitionRepository } from "./compensation/ctc-component-definition.repository";
import { CtcComponentDefinitionService } from "./compensation/ctc-component-definition.service";
import { CtcStructureTemplateController } from "./compensation/ctc-structure-template.controller";
import { CtcStructureTemplateRepository } from "./compensation/ctc-structure-template.repository";
import { CtcStructureTemplateService } from "./compensation/ctc-structure-template.service";
import { PayrollDocumentService } from "./document/payroll-document.service";
import { FinanceExportService } from "./finance-export/finance-export.service";
import { FnfController } from "./fnf/fnf.controller";
import { FnfRepository } from "./fnf/fnf.repository";
import { FnfService } from "./fnf/fnf.service";
import { Form16Controller } from "./form16/form16.controller";
import { Form16Service } from "./form16/form16.service";
import { Form12BAService } from "./perquisite/form12ba.service";
import { PerquisiteValuationController } from "./perquisite/perquisite-valuation.controller";
import { PerquisiteValuationRepository } from "./perquisite/perquisite-valuation.repository";
import { PerquisiteValuationService } from "./perquisite/perquisite-valuation.service";
import { IncentiveBonusController } from "./incentive-bonus/incentive-bonus.controller";
import { IncentiveBonusRepository } from "./incentive-bonus/incentive-bonus.repository";
import { IncentiveBonusService } from "./incentive-bonus/incentive-bonus.service";
import { EsicContributionStatusRepository } from "./esic/esic-contribution-status.repository";
import { StatutorySlabRepository } from "../compliance/statutory-slab.repository";
import { LoanAdvanceController } from "./loan-advance/loan-advance.controller";
import { LoanAdvanceRepository } from "./loan-advance/loan-advance.repository";
import { LoanAdvanceService } from "./loan-advance/loan-advance.service";
import { PayComponentController } from "./pay-component/pay-component.controller";
import { PayComponentRepository } from "./pay-component/pay-component.repository";
import { PayComponentService } from "./pay-component/pay-component.service";
import { PayslipController } from "./payslip/payslip.controller";
import { PayslipService } from "./payslip/payslip.service";
import { PayrollRunController } from "./run/payroll-run.controller";
import { PayrollRunRepository } from "./run/payroll-run.repository";
import { PayrollRunService } from "./run/payroll-run.service";
import { PayrollValidationService } from "./run/payroll-validation.service";
import { WebhookModule } from "../webhook/webhook.module";

/**
 * Payroll module, Phase 5's final workflow vertical — docs/03-module-specifications/09-payroll.md.
 * Wave 2 W2·E09 deepening (task tracker #82) added pay components, arrears,
 * and full-and-final settlement; a later gap-closure pass added loans and
 * advances (recurring installment deduction, wired into PayrollRunService),
 * incentives/bonus/variable pay (one type-tagged table, reusing ArrearEntry
 * for payout — zero payroll-engine changes), and a per-employee bank advice
 * letter (reusing the Document Generation engine from Foundation & Platform).
 */
@Module({
  imports: [AuthModule, PeopleModule, OrgModule, AttendanceModule, NotificationsModule, LeaveModule, WebhookModule, DocumentGenerationModule, PdfModule],
  controllers: [
    CompensationController,
    CtcComponentDefinitionController,
    CtcStructureTemplateController,
    PayrollRunController,
    PayslipController,
    PayComponentController,
    ArrearController,
    FnfController,
    LoanAdvanceController,
    IncentiveBonusController,
    Form16Controller,
    PerquisiteValuationController,
    TaxReportController,
    PriorEmploymentIncomeController,
  ],
  providers: [
    CompensationService,
    CompensationRepository,
    CtcComponentDefinitionService,
    CtcComponentDefinitionRepository,
    CtcStructureTemplateService,
    CtcStructureTemplateRepository,
    PayrollRunService,
    PayrollRunRepository,
    PayrollValidationService,
    PayslipService,
    PayComponentService,
    PayComponentRepository,
    ArrearService,
    ArrearRepository,
    FnfService,
    FnfRepository,
    FinanceExportService,
    IdentityFinanceRepository,
    EncryptionService,
    LoanAdvanceService,
    LoanAdvanceRepository,
    EsicContributionStatusRepository,
    StatutorySlabRepository,
    StatutoryComplianceRepository,
    TaxReportService,
    PriorEmploymentIncomeService,
    PriorEmploymentIncomeRepository,
    IncentiveBonusService,
    IncentiveBonusRepository,
    PayrollDocumentService,
    Form16Service,
    PerquisiteValuationRepository,
    PerquisiteValuationService,
    Form12BAService,
  ],
  exports: [PayrollRunRepository, PayslipService, CompensationRepository, IncentiveBonusService],
})
export class PayrollModule {}
