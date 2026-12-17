import { Module } from "@nestjs/common";
import { ApprovalMatrixModule } from "../approval-matrix/approval-matrix.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { OnboardingModule } from "../onboarding/onboarding.module";
import { PeopleModule } from "../people/people.module";
import { AssessmentQuestionController } from "./assessment/assessment-question.controller";
import { AssessmentQuestionRepository } from "./assessment/assessment-question.repository";
import { AssessmentQuestionService } from "./assessment/assessment-question.service";
import { ApplicationController } from "./candidate/application.controller";
import { ApplicationRepository } from "./candidate/application.repository";
import { ApplicationService } from "./candidate/application.service";
import { CandidateAssessmentController } from "./candidate/candidate-assessment.controller";
import { CandidateAssessmentRepository } from "./candidate/candidate-assessment.repository";
import { CandidateAssessmentService } from "./candidate/candidate-assessment.service";
import { CandidateController } from "./candidate/candidate.controller";
import { CandidateRepository } from "./candidate/candidate.repository";
import { CandidateService } from "./candidate/candidate.service";
import { ReferralController } from "./candidate/referral.controller";
import { ReferralService } from "./candidate/referral.service";
import { ReferralPayoutController } from "./candidate/referral-payout.controller";
import { ReferralPayoutRepository } from "./candidate/referral-payout.repository";
import { ReferralPayoutService } from "./candidate/referral-payout.service";
import { ScreeningChecklistController } from "./candidate/screening-checklist.controller";
import { ScreeningChecklistRepository } from "./candidate/screening-checklist.repository";
import { ScreeningChecklistService } from "./candidate/screening-checklist.service";
import { TalentPoolController } from "./candidate/talent-pool.controller";
import { TalentPoolListController } from "./candidate/talent-pool-list.controller";
import { TalentPoolRepository } from "./candidate/talent-pool.repository";
import { TalentPoolService } from "./candidate/talent-pool.service";
import { InternalMobilityController } from "./candidate/internal-mobility.controller";
import { InternalMobilityService } from "./candidate/internal-mobility.service";
import { CareerPortalController } from "./career-portal/career-portal.controller";
import { CareerPortalService } from "./career-portal/career-portal.service";
import { InterviewController } from "./interview/interview.controller";
import { InterviewFeedbackRepository } from "./interview/interview-feedback.repository";
import { InterviewPanelistRepository } from "./interview/interview-panelist.repository";
import { InterviewRoundRepository } from "./interview/interview-round.repository";
import { InterviewService } from "./interview/interview.service";
import { ManpowerPlanController } from "./manpower-plan/manpower-plan.controller";
import { ManpowerPlanRepository } from "./manpower-plan/manpower-plan.repository";
import { ManpowerPlanService } from "./manpower-plan/manpower-plan.service";
import { BackgroundCheckRepository } from "./offer/background-check.repository";
import { OfferController } from "./offer/offer.controller";
import { OfferRepository } from "./offer/offer.repository";
import { OfferService } from "./offer/offer.service";
import { RequisitionController } from "./requisition/requisition.controller";
import { RequisitionRepository } from "./requisition/requisition.repository";
import { RequisitionService } from "./requisition/requisition.service";
import { VendorController } from "./vendor/vendor.controller";
import { VendorRepository } from "./vendor/vendor.repository";
import { VendorService } from "./vendor/vendor.service";

/** Recruitment & ATS, Phase 6 — docs/03-module-specifications/06-recruitment-ats.md, deepened per Wave 3 E06. */
@Module({
  imports: [AuthModule, PeopleModule, OnboardingModule, NotificationsModule, ApprovalMatrixModule],
  controllers: [
    RequisitionController,
    CandidateController,
    CandidateAssessmentController,
    ReferralController,
    ReferralPayoutController,
    InternalMobilityController,
    ApplicationController,
    InterviewController,
    OfferController,
    ManpowerPlanController,
    VendorController,
    AssessmentQuestionController,
    CareerPortalController,
    ScreeningChecklistController,
    TalentPoolController,
    TalentPoolListController,
  ],
  providers: [
    RequisitionService,
    RequisitionRepository,
    ManpowerPlanService,
    ManpowerPlanRepository,
    CandidateService,
    CandidateRepository,
    CandidateAssessmentService,
    CandidateAssessmentRepository,
    ReferralService,
    ReferralPayoutService,
    ReferralPayoutRepository,
    InternalMobilityService,
    ApplicationService,
    ApplicationRepository,
    InterviewService,
    InterviewRoundRepository,
    InterviewFeedbackRepository,
    InterviewPanelistRepository,
    OfferService,
    OfferRepository,
    BackgroundCheckRepository,
    VendorService,
    VendorRepository,
    AssessmentQuestionRepository,
    AssessmentQuestionService,
    CareerPortalService,
    ScreeningChecklistRepository,
    ScreeningChecklistService,
    TalentPoolRepository,
    TalentPoolService,
  ],
  exports: [RequisitionRepository, ApplicationRepository, OfferRepository],
})
export class RecruitmentModule {}
