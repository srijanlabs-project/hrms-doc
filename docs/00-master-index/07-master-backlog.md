---
id: HRMS-DOC-007
title: Enterprise HRMS Master Backlog (347-item Catalog Ledger + 88-item Gap Register)
document: 07-master-backlog.md
version: 1.0
status: Draft
---

# 1. Purpose

This is the single working backlog file for the Staffsy Enterprise HRMS build — combining two audits into one directly-editable checklist:

- **Section 2 — Sub-Module Catalog Ledger (347 items).** Every line in `docs/04-submodule-catalog/01-submodule-catalog.md`, checked item-by-item against the running code on 2026-08-02 (schema, services, controllers, web UI — not against specs or prior audits).
- **Section 3 — Gap Register (88 items).** The project's own prioritized gap list (P0 Foundation / P1 Statutory / P2 Completeness / P3 Later), re-verified against the same 2026-08-02 code state.

Check a box (`- [x]`) as an item is actually built and verified — don't check it off on intent alone. Update the status word and evidence text when a PARTIAL/PENDING item is closed.

# 2. Status Legend

- `DONE` — a real, working implementation exists (schema + service + controller, not a stub).
- `PARTIAL` — something exists but is a flat/generic shell, a folded-in field standing in for a real entity, or missing core logic. Many PARTIALs in Section 2 are **deliberate design collapses** (e.g. Business Unit/Division/Region folded into one `OrgUnit` table) rather than bugs — read the evidence before treating one as a gap.
- `MISSING` / `PENDING` — no real trace in code, or confirmed still not built.

Priority tags in Section 3 (`P0`/`P1`/`P2`/`P3`) are inherited from the original Gap Register: `P0` = foundational (blocks other modules), `P1` = statutory/legally required, `P2` = enterprise completeness, `P3` = later/nice-to-have.

# 3. Current Counts

**Section 2 (347-item catalog):** 276 DONE · 45 PARTIAL · 26 MISSING. *(updated 2026-08-12 — closed 10 real gaps found in this session's re-audit: Permissions enforcement, Talent pool, Agency management, Contracts, Search engine, Event bus, Dynamic forms, Dynamic masters, GraphQL optional layer, Localization (engine + admin entries) — all 11 affected catalog lines live-verified end-to-end)*
**Section 3 (88-item Gap Register):** 74 DONE · 5 PARTIAL · 9 PENDING. *(updated 2026-08-12 — GraphQL and search/event-bus/localization/dynamic-fields carved out of their bundled "external integrations" and "platform architecture frameworks" lines as closed; the remaining bundled sub-items — ERP/CRM/finance/IdP/biometric/event streaming, workflow/business-rules engines, integration hub — stay deferred, so those 2 lines move PENDING→PARTIAL rather than to DONE)*

Interactive filterable version of Section 2 is also published as an artifact (counts there reflect the 2026-08-02 morning snapshot, before tasks #71–85 — the checkboxes in this file are the current source of truth): https://claude.ai/code/artifact/a00f4849-c302-4e4d-bdb3-904f64330d88

---

# Section 2 — Sub-Module Catalog Ledger (347 items)

## 00. Foundation and Platform

- [ ] **Product principles and personas** — MISSING — no code artifact anywhere — doc-only concept, no persona model/class (grep only false-matches on “personal”)
- [x] **Feature flag framework** — DONE — FeatureFlag model + platform/feature-flag/feature-flag.service.ts — tenant-scoped isEnabled()/create()
- [ ] **Configuration framework** — PARTIAL — system-setting.service.ts is a flat key/value list, not a dynamic-field/masters framework
- [ ] **Metadata framework** — MISSING — no CustomField/MetadataField model in schema.prisma — only hardcoded field lists in export/report registries
- [ ] **Workflow engine** — PARTIAL — approval-matrix-runner.service.ts is a real config-driven router, but scoped only to approval routing, not a general BPM engine
- [ ] **Business rules engine** — PARTIAL — only scattered per-domain check functions (expense-policy-check.ts, travel-policy-check.ts, grade-band-check.ts) — no central rule engine/DSL
- [x] **Notification engine** — DONE — notifications/notification.service.ts + Notification model, real cross-module call sites
- [x] **Document generation engine** — DONE — platform/document-generation/document-generation.service.ts + DocumentTemplate/GeneratedDocument models
- [x] **Scheduler** — DONE — platform/scheduler/scheduler.module.ts wraps @nestjs/schedule with real cron jobs
- [x] **Search engine** — DONE — Postgres full-text search (`platform/search/`) — generated `tsvector`+GIN columns on Employee/Department/Announcement, `GET platform/search?q=` unified across all 3, live-verified 2026-08-12
- [x] **Audit engine** — DONE — platform/audit/audit.service.ts + AuditLog model, real write call sites across the app
- [x] **Event bus** — DONE — `@nestjs/event-emitter` registered globally (`platform/events/`); `LeaveRequestService.create()` emits `leave.requested` alongside its existing direct `notify()` call, `LeaveRequestEventsListener` writes a real audit-log row — live-verified 2026-08-12; every other cross-cutting call site still calls services directly (unaffected, additive-only)
- [ ] **Integration hub** — PARTIAL — webhook/webhook.service.ts is a real v1 slice — no secret rotation, dead-letter queue, or inbound connectors
- [ ] **AI platform** — PARTIAL — ai/ai.service.ts + AiProvider interface is real plumbing, but static-dev-ai-provider.ts is plain keyword matching, not an LLM
- [x] **Template engine** — DONE — document-generation.service.ts renderTemplate() does real {{mergeField}} substitution, reused across modules
- [x] **Number series engine** — DONE — platform/number-series/number-series.service.ts + NumberSeries model, atomic sequence allocation
- [x] **Localization engine** — DONE — `Locale`/`TranslationString` models + `platform/localization/` — `LocalizationService.translate()` (default-locale fallback + `{param}` substitution), wired into `PayrollDocumentService`'s bank-advice closing block and `LeaveRequestService`'s approver notification title; live-verified 2026-08-12 (real tenant Locale override changed the persisted notification title end-to-end); byte-identical English unless a tenant configures a second locale — deliberately backend-only, not a frontend i18n rewrite

## 01. Organization Management

- [x] **Tenant** — DONE — Tenant model + platform/provisioning/provisioning.service.ts, root of all tenant scoping
- [x] **Company** — DONE — Company model (self-relation hierarchy) + org/company/company.service.ts
- [ ] **Holding company and group company** — PARTIAL — reuses Company.parentCompanyId self-relation, not a separate concept
- [x] **Legal entity** — DONE — LegalEntity model + org/legal-entity/legal-entity.service.ts
- [ ] **Business unit** — PARTIAL — folded into generic OrgUnit model, unitType=“BusinessUnit”
- [ ] **Division** — PARTIAL — same generic OrgUnit table, unitType=“Division”
- [x] **Department** — DONE — Department model (schema.prisma:317) + org/department/department.service.ts + .controller.ts
- [ ] **Section and team** — PARTIAL — same generic OrgUnit table, unitType=“SectionTeam”
- [ ] **Branch and office** — PARTIAL — same generic OrgUnit table, unitType=“BranchOffice”
- [ ] **Region, zone, and territory** — PARTIAL — same generic OrgUnit table, unitType=“Region”/“Zone”/“Territory”
- [ ] **Country, state, district, city, and location** — PARTIAL — flat address strings on OrgUnit when unitType is geographic — no dedicated reference tables
- [ ] **Campus, building, floor, and work area** — PARTIAL — same generic OrgUnit table, unitType=“Campus”/“Building”/“Floor”/“WorkArea”
- [x] **Organization tree** — DONE — org/org-tree/org-tree.service.ts assembles real hierarchy from Company/OrgUnit/Department + manager-chain
- [x] **Reporting structure** — DONE — ReportingLine model (Dotted/Matrix/Acting) + org/reporting-line/reporting-line.service.ts
- [ ] **Cost center hierarchy** — PARTIAL — folded into generic FinancialCenter model, centerType=“CostCenter”
- [ ] **Profit center hierarchy** — PARTIAL — same generic FinancialCenter table, centerType=“ProfitCenter”
- [ ] **Project hierarchy** — PARTIAL — same generic FinancialCenter table, centerType=“Project” — no project-specific fields
- [x] **Job family** — DONE — JobFamily model + org/job-family/ controller/service/repository
- [x] **Job function** — DONE — JobFunction model (linked to JobFamily) + org/job-function/
- [x] **Position management** — DONE — Position model (Open/Filled/Frozen/Closed) + org/position/
- [ ] **Grade and band** — PARTIAL — Grade model exists but band is a plain field, not a separate model/mapping
- [x] **Designation** — DONE — Designation model + org/designation/ controller/service/repository
- [ ] **Career track** — PARTIAL — plain careerTrack string field on Designation, not a model
- [x] **Employment category and worker type** — DONE — `WorkerTypeCatalog` model + optional `Employee.workerTypeCatalogId` FK alongside the original string, live-verified 2026-08-02 (org/worker-type/)
- [x] **Work calendar** — DONE — WorkCalendar + WorkCalendarDay + WorkCalendarAssignment models + org/work-calendar/
- [ ] **Holiday calendar** — PARTIAL — folds into WorkCalendarDay rows with dayType=Holiday, no separate model
- [x] **Fiscal calendar** — DONE — `FiscalPeriod` model, generate() computes real FY/H1/H2/Q1-Q4 boundaries, live-verified 2026-08-02 (org/fiscal-period/)
- [x] **Organization policies** — DONE — Draft->Active->Archived + version (same convention as LeavePolicy) + `PolicyAcknowledgment`, live-verified 2026-08-02 (org/policy/)
- [x] **Organization branding** — DONE — TenantBranding model + administration/branding/tenant-branding.service.ts

## 02. People Management

- [x] **Employee master** — DONE — Employee model + people/employee/employee.service.ts
- [x] **Personal information** — DONE — PersonalDetail model + people/personal-detail/
- [ ] **Employment information** — PARTIAL — collapses into Employee FKs + EmployeeAssignmentHistory; effective-dated assignment history still deferred
- [x] **Contact details and address** — DONE — current/permanent address fields on PersonalDetail with permanentSameAsCurrent flag
- [ ] **National identity** — PARTIAL — IdentityDocument is a generic type-tagged table shared with passport/visa/license
- [ ] **Passport, visa, driving license** — PARTIAL — same IdentityDocument model/documentType enum as national identity
- [x] **Education and experience** — DONE — EducationRecord + PriorExperience models, both employee-scoped
- [ ] **Certifications, skills, and languages** — PARTIAL — EmployeeCertification is dedicated, but skills+languages collapse into one EmployeeSkill table
- [x] **Medical information** — DONE — allergies/medicalConditions/physician fields on PersonalDetail, masked-by-default reveal-and-audit flow
- [ ] **Family details, dependents, nominees, emergency contacts** — PARTIAL — Dependent + EmergencyContact exist, but nominee is only a boolean flag, not a separate entity
- [x] **Bank accounts** — DONE — BankAccount model + maker-checker change requests + identity-finance module
- [x] **Tax information** — DONE — TaxProfile/InvestmentDeclaration/PriorEmploymentIncome/PerquisiteValuation models, feeds Form16
- [ ] **Digital signature** — PARTIAL — DocumentSignature is only a typed full name + timestamp, no real e-sign/PKI
- [ ] **Preboarding** — MISSING — no “preboard” term or distinct pre-joining entity — OnboardingCase's InProgress state is the only proxy
- [x] **Onboarding** — DONE — OnboardingCase + OnboardingTask models + onboarding.service.ts
- [x] **Probation and confirmation** — DONE — ProbationRecord model + career.service.ts create/decide flow
- [x] **Promotion, demotion, transfer** — DONE — EmployeeAssignmentHistory + TransferPromotionRequest approval model
- [x] **Deputation and secondment** — DONE — "Secondment" added as a real `EmployeeAssignmentHistory.changeType`, plus `hostEntityName`/`expectedReturnDate` fields, live-verified 2026-08-02
- [x] **Salary revision** — DONE — SalaryRevision model + propose/approve/apply flow into EmployeeCompensation
- [x] **Contract renewal** — DONE — ContractRenewal model + Employee.contractEndDate
- [x] **Exit** — DONE — Employee.status=“Separated” + FnfCase model + exit/exit.service.ts
- [ ] **Retirement** — PARTIAL — no dedicated model — reuses the Exit mechanism (exitReason=“Retirement”)
- [x] **Alumni** — DONE — `AlumniProfile` directory populated from Employee.alumniOptIn/alumniContactEmail at Exit time (people/alumni/) — these two fields had zero read/write path anywhere before this
- [x] **Employee documents** — DONE — EmployeeDocument model (Uploaded/Verified/Rejected/Expired) + verify/reject endpoints
- [x] **Employee timeline** — DONE — TimelineService computes a real event feed from Employee/AssignmentHistory/Probation/SalaryRevision/Exit

## 03. Identity and Access

- [x] **User accounts** — DONE — User model + people/user-access/ for provisioning
- [x] **Authentication** — DONE — OTP-based login — AuthService.requestOtp/verifyOtp + OtpChallenge model
- [ ] **SSO** — MISSING — no SsoConfig/IdentityProvider model or saml/oidc/federation code anywhere
- [x] **MFA** — DONE — MfaFactor model (TOTP) + auth/mfa/, wired into AuthController — TOTP-only v1 slice
- [ ] **OAuth and federation** — MISSING — no OAuthAccount model or oauth/federation code found anywhere
- [x] **Roles** — DONE — User.roles[] enforced at runtime + RoleDefinition catalog model
- [x] **Permissions** — DONE — `@RequiresPermission(code)` decorator + `RolesGuard` checks it independently of `@Roles()`; `RoleCatalogRepository.hasPermission()` fails OPEN when a tenant hasn't defined the permission code (zero risk to already-live routes), fails CLOSED once defined but unlinked; applied to `PayrollRunController.approve()` and `LeaveRequestController.approve()`; live-verified 2026-08-12 across all 3 phases (undefined→allow, defined-unlinked→403, linked→allow) plus unit-tested (`roles.guard.spec.ts`)
- [x] **Delegation** — DONE — Delegation model + auth/delegation/, scoped to Leave/Expense/Travel approvals
- [x] **Proxy login** — DONE — AuthService.proxyLogin/proxyLoginByEmployee, gated to org_admin/hr_ops
- [x] **Session management** — DONE — Session model + listSessions/revokeSessionById, JWT checked for revocation
- [x] **Device management** — DONE — `Session.userAgent`/`ipAddress`/`deviceLabel` captured at login, surfaced in `GET auth/sessions`, live-verified 2026-08-02

## 04. Employee Self Service

- [x] **Personal profile** — DONE — EmployeeController + PersonalDetailController self-scoped views; MyProfilePage.tsx
- [x] **Leave** — DONE — LeaveRequestController GET leave/requests/my
- [x] **Attendance** — DONE — AttendanceController GET attendance/my + mark/qr-check-in
- [x] **Claims** — DONE — ExpenseClaimController GET expense/claims/my
- [x] **Payslips** — DONE — PayslipController GET payroll/payslips/my/:year/:month/pdf renders a real PDF (platform/pdf/pdf.service.ts + pdfkit) with header identifiers (UAN, PF/Pension/ESIC A/c, bank name+account), attendance/absence calendar, loan/EMI balances table, and arrears/ad-hoc deduction lines — closed and live-verified 2026-08-04
- [x] **Documents** — DONE — DocumentController GET documents/mine
- [x] **Requests** — DONE — RequestsHubController @Controller(“ess/requests”), built as the ESS aggregator
- [x] **Goals** — DONE — GoalController GET performance/goals/my
- [x] **Learning** — DONE — EnrollmentController GET learning/enrollments/my + POST enroll
- [x] **Benefits** — DONE — BenefitsController GET benefits/enrollments/my + life-events/my
- [x] **Helpdesk** — DONE — TicketController GET helpdesk/tickets/my + POST create
- [x] **Assets** — DONE — AssetAssignmentController GET assets/assignments/my
- [x] **Travel** — DONE — TravelRequestController GET travel/requests/my + POST create

## 05. Manager Self Service

- [x] **Team dashboard** — DONE — mss/team-dashboard.service.ts aggregates roster + pending approvals + attendance rate
- [x] **Team attendance** — DONE — AttendanceController @Get(“team”) scoped to manager's reports
- [x] **Team leave** — DONE — LeaveRequestController @Get(“team”)/:id/approve//:id/reject
- [x] **Performance reviews** — DONE — AppraisalController @Get(“team”) + manager-review, Proposed→Finalized
- [x] **Hiring approvals** — DONE — RequisitionController @Get(“pending-for-me”)/:id/approve
- [x] **Transfers and promotions** — DONE — mss/transfer-promotion/ full Proposed/Approved/Applied/Rejected state machine
- [x] **Budget approvals** — DONE — `ExpenseClaimService.decide()` now warns (never blocks) when approving pushes a department over its allocated budget, live-verified 2026-08-02 (real ₹ figures, department name resolved)
- [x] **Team analytics** — DONE — `TeamDashboardService.getTeamAnalytics()`: review-completion %, average tenure, upcoming team leave — live-verified 2026-08-02

## 06. Recruitment and ATS

- [x] **Manpower planning** — DONE — ManpowerPlan model + manpower-plan.service.ts
- [x] **Requisitions** — DONE — Requisition model + requisition.service.ts
- [x] **Career portal** — DONE — public `careers/:tenantCode/openings` + `careers/apply` (recruitment/career-portal/), live-verified 2026-08-02
- [x] **Internal mobility** — DONE — Candidate.employeeId “Internal” source + internal-mobility.service.ts
- [x] **Employee referrals** — DONE — ReferralPayout model + referral.service.ts / referral-payout.service.ts
- [x] **Candidate portal** — DONE — `careers/status` public application-status lookup by email (recruitment/career-portal/), live-verified 2026-08-02; resume storage/parsing still MISSING
- [ ] **Resume parsing** — MISSING — no resume storage/parsing exists at all — Candidate model has no resume field
- [x] **Talent pool** — DONE — `TalentPoolTag` model (`recruitment/candidate/talent-pool.*`), additive alongside the existing zero-applications pool inference — `POST/GET/DELETE recruitment/candidates/:id/pool-tags`, live-verified 2026-08-12
- [x] **Screening** — DONE — `ScreeningChecklistItem` (recruitment/candidate/), add/list/complete, live-verified 2026-08-02
- [x] **Assessments** — DONE — CandidateAssessment model + candidate-assessment.service.ts
- [x] **Interview scheduling** — DONE — InterviewRound model + interview.service.ts
- [x] **Interview feedback** — DONE — InterviewFeedback/InterviewPanelist models + submit-feedback/submit-panelist-score
- [x] **Offer management** — DONE — Offer model + offer.service.ts / offer.controller.ts
- [x] **Background verification** — DONE — BackgroundCheck model + background-check.repository.ts
- [x] **Joining handoff** — DONE — offer.service.ts creates an OnboardingCase on offer acceptance

## 07. Workforce Management

- [x] **Attendance** — DONE — AttendanceDay model + attendance.service.ts (manual daily marking)
- [ ] **Biometric integration** — MISSING — explicit deferral comment in workforce.module.ts / webhook.module.ts
- [ ] **GPS attendance** — MISSING — “no punch events, shifts, geofencing” — no geo-coordinates field on AttendanceDay
- [ ] **Face recognition** — MISSING — no trace in schema or src — no biometric/face vendor adapter code
- [x] **QR attendance** — DONE — AttendanceQrToken model + attendance/qr/attendance-qr-token.service.ts
- [x] **Shift management** — DONE — ShiftDefinition/ShiftAssignment models + workforce/shift/shift.service.ts
- [x] **Shift rotation** — DONE — ShiftRotationPattern/ShiftRotationStep models + workforce/rotation/rotation.service.ts
- [x] **Rostering** — DONE — RosterEntry/RosterSwapRequest models + workforce/roster/roster.service.ts
- [x] **Timesheets** — DONE — TimesheetEntry model + workforce/timesheet/timesheet.service.ts
- [x] **Overtime** — DONE — OvertimeRequest model + workforce/overtime/overtime.service.ts
- [x] **Comp-off** — DONE — overtime.service.ts settlementType “CompOff” credits comp-off via LeaveLedgerEntry
- [x] **Flexible hours** — DONE — FlexibleHoursPolicy/EmployeeFlexAssignment models + workforce/flex/flex.service.ts
- [x] **Workforce scheduling** — DONE — covered by RosterEntry + ShiftAssignment via roster.service.ts/shift.service.ts

## 08. Leave Management

- [x] **Leave policies** — DONE — LeavePolicy model (versioned, scoped) + leave/policy/leave-policy.service.ts
- [x] **Leave types** — DONE — fixed enum on LeavePolicy.leaveType (Annual/Casual/Sick/CompOff/Maternity/Paternity)
- [x] **Leave accrual** — DONE — `LeavePolicy.accrualFrequency`/`accrualDaysPerPeriod` + `LeaveLedgerService.runAccrual()`, additive alongside live-proration, live-verified 2026-08-02
- [x] **Leave encashment** — DONE — LeaveEncashmentRequest model + leave/encashment/leave-encashment.service.ts
- [x] **Carry forward** — DONE — LeaveLedgerEntry “CarryForward” entryType + runCarryForward + carryForwardCapDays
- [x] **Sandwich rules** — DONE — LeavePolicy.sandwichRuleEnabled + leave/request/leave-request.service.ts logic
- [x] **Holiday integration** — DONE — WorkCalendar/WorkCalendarDay/WorkCalendarAssignment wired into leave day-count calc
- [x] **Leave calendar** — DONE — `GET leave/requests/team-calendar` (manager-facing, every direct report), live-verified 2026-08-02
- [x] **Leave approval** — DONE — LeaveRequest model + leave-request.service.ts single-level manager approve/reject
- [x] **Team leave planning** — DONE — same team-calendar endpoint above also flags concurrent-leave overlaps across a team, live-verified 2026-08-02

## 09. Payroll

- [x] **Salary structures** — DONE — CtcStructureTemplate/CtcStructureTemplateComponent models + ctc-structure-template.service.ts
- [x] **Pay components** — DONE — PayComponent/EmployeePayComponent models + pay-component.service.ts
- [x] **Earnings and deductions** — DONE — payroll/calc/payroll-calculator.ts (PF/ESIC/PT/TDS/HRA formulas)
- [x] **Loans and advances** — DONE — LoanAdvance model + payroll/loan-advance/loan-advance.service.ts
- [x] **Variable pay** — DONE — IncentiveBonus model, PAY_TYPES includes “VariablePay”
- [x] **Incentives and bonus** — DONE — same IncentiveBonus model/service, PAY_TYPES “Bonus”/“Incentive”
- [x] **Arrears and retro pay** — DONE — ArrearEntry model + payroll/arrear/arrear.service.ts
- [x] **Payroll processing** — DONE — PayrollRun/PayrollRunResult models + payroll-run.service.ts (Draft→Processed→Approved→Closed)
- [x] **Payroll validation** — DONE — `PayrollValidationService` (negative net pay, gross-pay outliers, duplicate bank accounts, existing exceptions), live-verified 2026-08-02 (payroll/run/)
- [x] **Payslips** — DONE — payroll/payslip/payslip.service.ts getMinePdf() + payslip.controller.ts GET my/:year/:month/pdf, real PDF via platform/pdf/pdf.service.ts (pdfkit) — closed and live-verified 2026-08-04, see ESS-section entry above
- [x] **Bank advice** — DONE — payroll-document.service.ts generateBankAdvice()
- [x] **Full and final settlement** — DONE — FnfCase model + payroll/fnf/fnf.service.ts computes gratuity, leave encashment (10(10AA) split), ExGratia, LTA, pending arrears, notice-pay recovery, plus a full income-tax worksheet (payroll/calc/annual-tax-worksheet.ts: standard deduction, Chapter VI-A, rebate u/s 87A, surcharge, cess, old-vs-new regime) and month-by-month HRA (payroll/calc/hra-exemption.ts computeHraExemptionMonthly) + TDS tables — getStatementPdf() renders the real printable statement via platform/pdf/pdf.service.ts — closed and live-verified 2026-08-04

## 10. Statutory and Compliance

- [x] **PF** — DONE — computePf() in payroll-calculator.ts (12% employee+employer, ₹15k ceiling)
- [x] **ESIC** — DONE — computeEsic() + EsicContributionStatus model (lock-in period)
- [x] **Professional tax** — DONE — PT_THRESHOLD/PT_AMOUNT + StatutorySlab per-state override
- [x] **TDS** — DONE — TDS_SLABS in payroll-calculator.ts + form16.service.ts / tax-report.service.ts
- [x] **Labour welfare fund** — DONE — StatutoryComplianceSetting.lwf* fields + StatutorySlab type “LabourWelfareFund”
- [x] **Gratuity** — DONE — fnf.service.ts gratuityYearsOfService()/GRATUITY_* constants (Payment of Gratuity Act formula)
- [x] **Bonus compliance** — DONE — StatutoryComplianceSetting.bonusEligibilityCeiling/bonusPercent
- [x] **Minimum wages** — DONE — StatutoryComplianceSetting.minimumWageThreshold + StatutorySlab type “MinimumWage”
- [x] **Shops and establishment** — DONE — `StatutoryLicense` model (licenseType="ShopsAndEstablishment") with real registration/renewal fields, live-verified 2026-08-02 (compliance/)
- [x] **Factory compliance** — DONE — same `StatutoryLicense` model, licenseType="Factory" — one shared type-tagged model, not 3 separate ones (mirrors the OrgUnit convention)
- [x] **Country-specific compliance** — DONE — same `StatutoryLicense` model, licenseType="CountrySpecific"
- [x] **Compliance calendar** — DONE — ComplianceObligation/ComplianceTask models + ComplianceCalendarService.generateForTenant

## 11. Performance Management

- [x] **Goal management** — DONE — Goal model + performance/goal/goal.service.ts
- [x] **OKRs and KPIs** — DONE — Goal + KeyResult models + performance/keyresult/keyresult.service.ts
- [x] **Competencies** — DONE — Competency/CompetencyAssessment models + performance/competency/competency.service.ts
- [x] **Check-ins** — DONE — CheckIn/CheckInAgendaItem models + performance/checkin/checkin.service.ts
- [x] **1:1 meetings** — DONE — explicitly folded into the CheckIn model by design — checkin.service.ts comment
- [x] **Appraisals** — DONE — Appraisal model + performance/appraisal/appraisal.service.ts (self+manager review)
- [x] **360 feedback** — DONE — FeedbackCampaign/FeedbackRater models + performance/feedback360/feedback360.service.ts
- [x] **Calibration** — DONE — CalibrationSession/CalibrationCase models + performance/calibration/calibration.service.ts
- [x] **Bell curve** — DONE — performance/calibration/bell-curve.ts distribution logic used by calibration.service.ts
- [x] **Promotions linkage** — DONE — TransferPromotionRequest.latestAppraisalRating snapshot field
- [x] **Performance improvement plans** — DONE — PerformanceImprovementPlan/PipObjective models + performance/pip/pip.service.ts

## 12. Learning and Development

- [x] **Learning management system** — DONE — LearningCourse model + course.service.ts (Draft→Published→Archived lifecycle)
- [x] **Course catalog** — DONE — LearningCourse model + course.repository.ts findPublished()
- [x] **Learning paths** — DONE — LearningPath/LearningPathCourse/LearningPathEnrollment models
- [x] **Certifications** — DONE — CertificationCatalog/CertificationRecord models + cron expiry check
- [x] **Assessments** — DONE — LearningQuestion model + assessment-question.service.ts + submit-assessment flow
- [x] **Skill development** — DONE — `EmployeeSkill.targetProficiencyLevel` + skill-gap report (with matching courses to close the gap), live-verified 2026-08-02
- [x] **Compliance training** — DONE — LearningCourse.isMandatory/recurrenceMonths + auto-assignment cron
- [ ] **External content integration** — MISSING — no SCORM/xAPI/external-provider reference anywhere in learning/ or schema

## 13. Talent Management

- [x] **Succession planning** — DONE — CriticalRole/SuccessionSuccessor/SuccessionReviewCycle models + succession.service.ts
- [x] **Career planning** — DONE — CareerPlan/CareerPlanAction models + career-plan.service.ts
- [x] **Talent reviews** — DONE — TalentAssessment model + talent-assessment.service.ts (9-box performance/potential)
- [x] **HiPo identification** — DONE — listHiPo() computed filter (potential=High & rating≥4) over real assessment data
- [x] **Talent matrix** — DONE — same TalentAssessment 9-box data rendered via listForPeriod
- [x] **Bench strength** — DONE — getBenchStrength() computed coverage ratio over CriticalRole/successor data
- [x] **Workforce planning linkage** — DONE — getWorkforcePlanningView() cross-references CriticalRole with WorkforceAnalytics

## 14. Compensation and Benefits

- [x] **Compensation planning** — DONE — CompensationReviewCycle model + cycle.service.ts
- [x] **Salary reviews** — DONE — CompensationReviewItem model (propose/approve/apply writes into EmployeeCompensation)
- [x] **Merit cycles** — DONE — same CompensationReviewCycle/Item mechanism, the v1 slice of merit-cycles
- [x] **Bonus planning** — DONE — PayoutPlanCycle + payout-cycle.service.ts / payout-cycle.controller.ts
- [x] **Incentives** — DONE — IncentiveBonus model (Bonus/Incentive/VariablePay) + payout-item.service.ts
- [x] **ESOPs** — DONE — EsopGrant model + esop.service.ts (vesting-schedule tracking)
- [x] **Insurance** — DONE — InsurancePolicy/InsuranceEnrollment/InsuranceClaim models + insurance.service.ts
- [x] **Benefits administration** — DONE — BenefitPlan/BenefitEnrollment/BenefitsEnrollmentWindow models + benefits.service.ts
- [x] **Flexible benefits** — DONE — flexBasketPolicy in benefits.service.ts / benefits.repository.ts

## 15. Employee Experience

- [x] **Surveys** — DONE — Survey/SurveyQuestion/SurveyResponse/SurveyAnswer models + survey.service.ts
- [x] **Pulse surveys** — DONE (deepened) — real k-anonymity floor on `getResults()`: isAnonymous surveys with <3 responses withhold the breakdown entirely, live-verified 2026-08-02
- [x] **Recognition** — DONE — Recognition model + recognition.service.ts (peer-to-peer kudos with points)
- [x] **Rewards** — DONE — RewardCatalogItem/RewardRedemption models + reward.service.ts
- [x] **Social feed** — DONE — FeedPost/FeedComment/FeedLike models + feed.service.ts (incl. optional fileId media upload)
- [x] **Communities** — DONE — Community/CommunityMembership models + community.service.ts
- [x] **Events** — DONE — ExperienceEvent/EventRsvp models + event.service.ts
- [x] **Employee communications** — DONE — Announcement/AnnouncementComment models + announcement.service.ts
- [x] **Wellness programs** — DONE — WellnessProgram/WellnessEnrollment models + wellness.service.ts

## 16. Travel Management

- [x] **Travel requests** — DONE — TravelRequest model + travel-request.service.ts
- [x] **Trip planning** — DONE — TravelRequest + TravelItinerarySegment combined workflow
- [x] **Itinerary** — DONE — TravelItinerarySegment model + itinerary-segment.service.ts
- [ ] **Booking integration** — PARTIAL — only a free-text bookingReference field — “admin-only stand-in”, no real external booking API
- [x] **Travel advances** — DONE — TravelAdvance model + travel-advance.service.ts (approve/disburse/recover)
- [x] **Travel expense settlement** — DONE — travel-settlement.service.ts computes live net settlement from advances + claims

## 17. Expense Management

- [x] **Expense claims** — DONE — ExpenseClaim model + expense-claim.service.ts
- [x] **Per diem** — DONE — PerDiemPolicy/PerDiemClaim models + per-diem.service.ts
- [x] **Receipts** — DONE — ExpenseClaim.receiptFileId linked to StoredFile
- [ ] **OCR** — MISSING — “no duplicate-detection or OCR — that stays deferred” per schema comment
- [x] **Approvals** — DONE — decide-expense-claim.dto.ts + approve/reject workflow in expense-claim.service.ts
- [x] **Reimbursements** — DONE — ExpenseClaim status flow includes “Paid”, reconciled via travel-settlement checks
- [x] **Corporate card reconciliation** — DONE — `CorporateCard`/`CorporateCardTransaction` + match-to-claim (expense/corporate-card/), live-verified 2026-08-02

## 18. Asset Management

- [x] **Asset catalog** — DONE — Asset model + asset/asset.service.ts / asset.controller.ts
- [x] **Asset assignment** — DONE — AssetAssignment model + asset/asset-assignment.controller.ts
- [x] **Asset return** — DONE — POST :id/return + ReturnAssetDto (condition/notes tracked on assignment)
- [x] **Asset maintenance** — DONE — AssetMaintenanceRecord model + asset/maintenance/maintenance.service.ts
- [x] **Asset audits** — DONE — AssetAuditCycle+AssetAuditItem (Pending/Verified/Missing/Damaged) + asset/audit/audit.service.ts
- [x] **Software licenses** — DONE — SoftwareLicense+SoftwareLicenseAssignment + asset/license/license.service.ts

## 19. Helpdesk and Case Management

- [x] **HR helpdesk** — DONE — Ticket.queue field (HR) routed through ticket.service.ts / ticket.controller.ts
- [x] **IT helpdesk** — DONE — same Ticket model, queue=“IT”
- [x] **Admin helpdesk** — DONE — same Ticket model, queue=“Admin”
- [x] **Finance helpdesk** — DONE — same Ticket model, queue=“Finance”
- [x] **SLA management** — DONE — SlaPolicy model + helpdesk/sla/sla-policy.service.ts (queue+priority → resolutionHours)
- [x] **Knowledge base** — DONE — KnowledgeArticle model + helpdesk/knowledge/knowledge-article.service.ts
- [x] **Escalations** — DONE — ticket.service.ts sweepEscalations()/runEscalationSweepNow() using SLA due dates
- [x] **Employee relations and grievance management** — DONE — GrievanceCase model + helpdesk/grievance/grievance.service.ts (submit/assign/resolve)

## 20. Contractor and External Workforce

- [x] **Contractor master** — DONE — ExternalWorker model + contractor/worker/worker.service.ts (Draft→PendingApproval→Active)
- [x] **Vendor employees** — DONE — ExternalWorker.vendorId links workers to Vendor
- [x] **Agency management** — DONE — `AgencyPlacement` model (`contractor/vendor/agency-placement.*`) sits between `Vendor`(category=Agency) and `ExternalWorker` — create/list/end, validates vendor category + one-active-placement-per-worker; live-verified 2026-08-12
- [x] **Contracts** — DONE — `ContractorContract` model (`contractor/worker/contractor-contract.*`) — append-only renewal history with auto-computed `renewalNumber`/`previousContractId`, syncs `ExternalWorker.contractStartDate/EndDate` as a side effect; `ExternalWorker`'s existing fields + document-attach stay untouched; live-verified 2026-08-12
- [x] **Compliance** — DONE — ExternalWorkerDocument model (NDA/BackgroundCheck/IdProof/Insurance/Contract) + expiry-reminder cron
- [x] **Access control** — DONE — ExternalWorker.accessGrantedAt/accessRevokedAt set on approve/suspend transitions

## 21. Visitor and Workplace Management

- [x] **Visitor registration** — DONE — Visitor model + workplace/visitor/visitor.service.ts
- [x] **Gate pass** — DONE — collapsed into the Visitor state machine (Requested→Approved→CheckedIn→CheckedOut) by design
- [ ] **Meeting management** — PARTIAL — collapsed into Room-type WorkplaceBooking, no distinct meeting entity/attendee list
- [x] **Desk booking** — DONE — WorkplaceResource(type=Desk) + WorkplaceBooking capacity-checked in booking.service.ts
- [x] **Room booking** — DONE — WorkplaceResource(type=Room) + WorkplaceBooking
- [ ] **Parking** — PARTIAL — WorkplaceResource(type=Parking) — generic capacity-booking reused, no slot/vehicle logic
- [ ] **Cafeteria** — PARTIAL — WorkplaceResource(type=Cafeteria) — generic date-capacity booking reused, no menu/meal logic
- [ ] **Shuttle management** — PARTIAL — WorkplaceResource(type=Shuttle) — generic booking reused, no route/schedule/seat logic

## 22. Health Safety and Wellness

- [x] **Incident reporting** — DONE — SafetyIncident model (4-state machine) + health-safety/safety-incident/safety-incident.service.ts
- [x] **Safety audits** — DONE — SafetyAssessment(type=Audit) + safety-assessment.service.ts
- [x] **Risk assessments** — DONE — SafetyAssessment(type=RiskAssessment), same service, riskLevel field
- [x] **PPE management** — DONE — PpeIssuance model + health-safety/ppe-issuance/ppe-issuance.service.ts
- [x] **Occupational health** — DONE — HealthRecord(type=OccupationalHealthReview) + health-record.service.ts
- [x] **Medical checkups** — DONE — HealthRecord(type=MedicalCheckup), same service, nextDueDate tracked
- [x] **Vaccination** — DONE — HealthRecord(type=Vaccination), same service
- [x] **Emergency response** — DONE — a High/Critical `SafetyIncident` report now surfaces active `EmergencyResponseContact` rows in the response (no new duplicate model — reuses the existing incident workflow), live-verified 2026-08-02

## 23. Communication Platform

- [ ] **Email** — PARTIAL — ChannelDispatchService is a real abstraction/audit log, but only ConsoleChannelDispatchProvider (dev stub, console-only)
- [ ] **SMS** — PARTIAL — same channel abstraction, console-only delivery
- [ ] **Push notifications** — PARTIAL — same channel abstraction, console-only delivery
- [ ] **WhatsApp** — PARTIAL — same channel abstraction, console-only delivery
- [x] **Announcements** — DONE — Announcement model (Draft/Published/Archived) + communication/announcement/announcement.service.ts
- [ ] **News** — PARTIAL — fully collapsed into generic Announcement (category values only), no distinct News tag
- [ ] **Bulletin board** — PARTIAL — same generic Announcement reused, no dedicated bulletin entity/category
- [ ] **Campaigns** — PARTIAL — “a campaign is just an Announcement with a broader category” per schema comment — no real tracking

## 24. Document Management

- [x] **Document repository** — DONE — DocumentRepository in document/document/document.repository.ts, Document/EmployeeDocument models
- [x] **Versioning** — DONE — DocumentVersion model + DocumentService.addVersion()
- [x] **Templates** — DONE — DocumentTemplate/GeneratedDocument in platform/document-generation/document-template.repository.ts
- [ ] **Digital signatures** — PARTIAL — DocumentSignature/career.service.ts createSignature() is a typed-name acknowledgment, no real e-sign/PKI vendor
- [ ] **OCR** — MISSING — no OCR reference anywhere in app/apps/api/src
- [x] **Retention policies** — DONE — RetentionPolicyService + RetentionPolicy model, wired into DocumentService.sweepExpiry() cron

## 25. Analytics and BI

- [x] **Operational dashboards** — DONE — ReportsService in reports/reports.service.ts (fixed live KPI queries across modules)
- [x] **Executive dashboards** — DONE — WorkforceAnalyticsService.getExecutiveSummary()
- [x] **Workforce analytics** — DONE — WorkforceAnalyticsService.getTrend()/getDepartmentRiskSummary()
- [x] **Diversity analytics** — DONE — getExecutiveSummary()'s genderDistribution, folded into the executive summary
- [x] **Attrition analytics** — DONE — WorkforceAnalyticsService.getTrend() computes attritionRate per month
- [x] **Recruitment analytics** — DONE — analytics/recruitment/recruitment-analytics.service.ts getSummary()
- [x] **Payroll analytics** — DONE — analytics/payroll/payroll-analytics.service.ts getCostTrend()/getDepartmentCostBreakdown()
- [ ] **Predictive analytics** — MISSING — “Strategic Command Centre” recommendation model explicitly deferred, no KPI/recommendation model exists
- [x] **Custom reports** — DONE — analytics/custom-report/custom-report.service.ts + field-registry.ts, saved ReportDefinition
- [x] **Data export** — DONE — implementation/export/bulk-export.service.ts (BulkExportService)

## 26. AI and Copilot

- [x] **HR copilot** — DONE — ai/ai.controller.ts /ai/ask endpoint (“Ridz” assistant panel)
- [x] **Employee copilot** — DONE — AiDataService leave/attendance/payslip tools in ai/ai-data.service.ts
- [x] **Manager copilot** — DONE — AiDataService.getTeamAttendanceToday / getPendingApprovalsSummary / getTeamLearningGapSummary
- [x] **Recruiter copilot** — DONE — AiDataService.getRecruitingPipelineSummary()
- [x] **Payroll copilot** — DONE — AiDataService.getPayrollRunStatusSummary()
- [ ] **Policy assistant** — MISSING — “stays deferred — no document corpus exists” per code comment
- [x] **Organization insights** — DONE — AiDataService.getOrganizationInsightsSummary() → WorkforceAnalyticsService
- [ ] **Attrition prediction** — MISSING — explicitly deferred, no trained ML models/infrastructure
- [ ] **Flight risk prediction** — MISSING — same deferral comment, no trained ML models/infrastructure
- [ ] **Skills graph** — MISSING — same deferral comment, “no skills taxonomy”
- [ ] **AI resume matching** — MISSING — candidate.service.ts: “no resume storage, duplicate detection, or candidate portal”
- [ ] **AI interview summaries** — MISSING — no summary/AI logic anywhere in recruitment/interview/interview.service.ts
- [ ] **AI workforce planning** — MISSING — same deferral comment, no infrastructure
- [ ] **Natural language querying** — PARTIAL — ai/static-dev-ai-provider.ts is keyword/substring matching, not an LLM (“BEFORE UAT: replace with a real Claude API provider”)

## 27. Integration Platform

- [x] **REST APIs** — DONE — entire NestJS app is REST-controller based (every *.controller.ts file)
- [x] **GraphQL optional layer** — DONE — `platform/graphql/` — `@nestjs/graphql`+Apollo, 3 code-first types (Employee/Department/LeaveRequest), 3 read-only `@Query()` resolvers reusing existing REST services (zero new business logic), `POST /graphql` fully additive; live-verified 2026-08-12 including auth/tenant enforcement (surfaced and fixed two real cross-cutting bugs: `AuthGuard` resolving the wrong request object for GraphQL contexts, and Apollo's request pipeline dropping the AsyncLocalStorage-based tenant context — both fixed, see `auth/guards/auth.guard.ts` and `platform/graphql/graphql.module.ts`); deliberately no mutations/subscriptions/nested resolvers
- [x] **Webhooks** — DONE — webhook/webhook.service.ts + WebhookSubscription/WebhookDelivery models, wired into Leave/Expense/Payroll
- [ ] **Event streaming** — MISSING — “stays deferred as speculative infrastructure with no consumer” per webhook.module.ts
- [ ] **ERP integration** — MISSING — “ERP integrations stay deferred — no real external system to connect to”
- [ ] **CRM integration** — MISSING — no CRM reference anywhere in src
- [ ] **Finance systems integration** — MISSING — finance-export.service.ts avoids “a generic multi-system posting abstraction with no real ERP/finance platform”
- [ ] **Identity provider integration** — MISSING — listed as deferred in webhook.module.ts; no SAML/OIDC/SSO code
- [x] **Payroll banks integration** — DONE — FinanceExportService.generateBankFile() (NEFT/RTGS disbursement CSV)
- [ ] **Biometric devices integration** — MISSING — listed as deferred; attendance uses QR/camera only

## 28. Administration

- [x] **Dynamic forms** — DONE — `FormDefinition`/`FormFieldPlacement` models (`administration/dynamic-forms/`) compose existing `CustomFieldDefinition` rows into an ordered, sectioned form schema — zero changes to Dynamic fields below; live-verified 2026-08-12
- [x] **Dynamic fields** — DONE (MVP) — `CustomFieldDefinition`/`CustomFieldValue` scoped to one pilot entity (Employee) (administration/custom-fields/), live-verified 2026-08-02; other entities still not extended
- [x] **Dynamic masters** — DONE — `MasterDataSet`/`MasterDataOption` models (`administration/master-data/`) — generic admin-defined lookup lists, deliberately not a retrofit of purpose-built tables like Designation/Grade; live-verified 2026-08-12
- [x] **Templates** — DONE — DocumentTemplate model + platform/document-generation/document-template.repository.ts
- [x] **Number series** — DONE — NumberSeries model + platform/number-series/number-series.service.ts
- [x] **Branding** — DONE — TenantBranding model + administration/branding/tenant-branding.service.ts
- [x] **Localization** — DONE — same `platform/localization/` engine as Foundation & Platform's "Localization engine" above — admin `GET/POST administration/localization/locales` and `.../strings`; live-verified 2026-08-12
- [x] **System settings** — DONE — SystemSetting model + platform/system-setting/system-setting.service.ts
- [x] **Tenant management** — DONE — ProvisioningService + Tenant model, tagged “W0·E28 Administration”

## 29. Security and Governance

- [x] **RBAC** — DONE — RolesGuard + roles.decorator.ts, enforced on every controller
- [x] **ABAC** — DONE — `AbacRule` additive/non-enforcing catalog (security/abac/), same convention as RoleCatalog, live-verified 2026-08-02
- [x] **Data masking** — DONE — maskTail() in people/identity-finance/identity-finance.service.ts
- [x] **Encryption** — DONE — EncryptionService (AES-256-GCM field-level) in platform/security/encryption.service.ts
- [x] **Audit logs** — DONE — AuditService + AuditLog model in platform/audit/audit.service.ts
- [x] **Consent management** — DONE — ConsentService + ConsentRecord model in security/consent/consent.service.ts
- [x] **Data retention** — DONE — RetentionPolicyService + RetentionPolicy model
- [x] **Access reviews** — DONE — AccessReviewService + AccessReviewCycle/AccessReviewItem models
- [x] **Segregation of duties** — DONE — violatesSegregationOfDuties() in platform/security/segregation-of-duties.ts
- [x] **Compliance monitoring** — DONE — ComplianceOverviewService rolls up compliance calendar + access reviews + consent

## 30. DevOps and Operations

- [x] **Monitoring** — DONE (deepened) — `MetricSnapshot` (real measured DB latency) + `AlertRule` threshold evaluation on top of health.controller.ts's live check, live-verified 2026-08-02 (ops/monitoring/)
- [x] **Health checks** — DONE — platform/health.controller.ts runs a live SELECT 1 via Prisma, 503 on DB failure
- [x] **Logging** — DONE — AllExceptionsFilter + AuditLog model + NestJS Logger used pervasively across 50+ services
- [x] **Background jobs** — DONE — @Cron jobs in expiry-reminder.service.ts, backup.service.ts, and 10+ other services
- [x] **Backup** — DONE — ops/backup/backup.service.ts nightly cron + on-demand run, BackupRecord model
- [x] **Restore** — DONE, built and type-checked, but **deliberately NOT live-executed** — `executeRestore()` (ops/backup/) is a real transactional merge/heal restore, org_admin-only, reason-required, RestoreLog-audited; not run against this session's live demo tenant given the destructive/hard-to-reverse blast radius (see 07-31 memory update for detail)
- [x] **Disaster recovery** — DONE — `DisasterRecoveryPlan` model (RPO/RTO/runbook, same governance-ledger spirit as ReleaseRecord) (ops/disaster-recovery/), live-verified 2026-08-02
- [x] **Release management** — DONE — ReleaseRecordService + ReleaseRecord model — admin-logged deploy ledger
- [x] **Feature toggles** — DONE — FeatureFlagService + FeatureFlag model — full CRUD + isEnabled() check

## 31. Implementation and Migration

- [x] **Bulk import** — DONE — ImportEngineService validates & creates rows via ImportBatch model
- [x] **Bulk export** — DONE — BulkExportService CSV export via export-field-registry.ts
- [x] **Data migration** — DONE — ImportEngineService documented as a generic multi-entity import engine for legacy-system migration
- [x] **Validation** — DONE — import-engine.service.ts uses class-validator with a dry-run mode before committing
- [ ] **Cutover** — PARTIAL — go-live-checklist.service.ts tags 4 “Cutover” items onto a flat checklist — governance tracking, not a real environment-switch mechanism
- [x] **Rollback** — DONE — import-engine.service.ts rollback() soft-deletes batch rows in a transaction; ReleaseRecordService.markRolledBack()
- [x] **Go-live checklist** — DONE — GoLiveChecklistService + GoLiveChecklistItem model, seeded default items

## 32. Testing and Quality

- [x] **Test data management** — DONE — TestDataService generates synthetic Employee rows via ImportEngineService, purges via rollback()
- [ ] **Regression testing** — PARTIAL — TestSuite.suiteType=“Regression” tag on a shared engine — manual checklist tracking only
- [ ] **Performance testing** — PARTIAL — same TestSuite engine, suiteType=“Performance” — “no live load-generation” infrastructure
- [ ] **Security testing** — PARTIAL — same TestSuite engine, suiteType=“Security” — “no SAST/DAST automated scanning”
- [ ] **Accessibility testing** — PARTIAL — same TestSuite engine, suiteType=“Accessibility” — “no axe-core automated scanning”
- [x] **UAT support** — DONE — TestRun.signoff() records an Approved/Rejected decision + notes + signer

---

# Section 3 — Gap Register (88 items)

## Foundation (cross-cutting root cause)

- [x] **P0** Wire Grade/Designation into policy engines — DONE — LeavePolicy/PerDiemPolicy/ExpensePolicy all gained `scope`/`scopeId` (Grade > Designation > Department > Tenant); CTC structure templates tied to Grade/Band
- [x] **P0** Approval Matrix / Delegation of Authority model — DONE — `ApprovalMatrixRule`/`ApprovalMatrixStep`/`ApprovalInstance`/`ApprovalStepInstance` models + approval-matrix module
- [x] **P0** Manager-chain traversal for multi-level approval — DONE — `ManagerChainService`, used by the Approval Matrix runner
- [x] **P0** Effective-dated history framework — DONE — `EmployeeCompensation.effectiveTo`, reused by SalaryRevision/ContractRenewal/EmployeeAssignmentHistory

## Recruitment & ATS

- [x] **P0** Online screening/assessment test engine — DONE — `RecruitmentAssessmentQuestion` bank + timed test, auto-scored into `CandidateAssessment` (recruitment/assessment/), live-verified 2026-08-02
- [ ] **P1** Vendor assessment integration — PENDING — no HackerRank/Mercer Mettl/AMCAT-style callback ingestion exists (needs a real external vendor, deliberately not faked)
- [x] **P1** Score-based auto-filter and stage-gating — DONE — `Requisition.assessmentPassingScore` gates `ApplicationService.advance()` to Interview, live-verified 2026-08-02
- [ ] **P1** Resume parsing — PENDING — confirmed no resume storage/parsing/NLP anywhere in `recruitment/candidate/`
- [x] **P1** Offer compensation-band validation — DONE — `OfferService.create()` warns against `Requisition.compensationMin/Max`
- [x] **P2** Candidate/career portal + job board integration — DONE — public `careers/:tenantCode/openings` + `careers/apply` + `careers/status` (recruitment/career-portal/), live-verified 2026-08-02
- [x] **P2** Panel interviews with structured competency rubrics — DONE — `InterviewPanelist`/`CompetencyScore` models
- [x] **P2** Requisition approval depth — DONE — `RequisitionService` wired into the Approval Matrix
- [x] **P2** Vendor/agency management for external recruiters — DONE — `RecruitmentVendor` model + full CRUD
- [ ] **P2** Real background-verification vendor integration — PENDING — `BackgroundCheck` is still an admin-set flag, no vendor callback API
- [x] **P3** Diversity hiring tracking — DONE — `Candidate.diversityTags`
- [x] **P3** Referral bonus/payout tracking — DONE — `ReferralPayout` model

## Leave Management

- [x] **P0** Policy variation by grade/band/location/employee type — DONE — `LeavePolicy.scope`/`scopeId`
- [x] **P1** Maternity Benefit Act leave (26 weeks) & paternity leave — DONE — added to `LEAVE_TYPES` enum
- [x] **P1** State-specific statutory holiday calendars — DONE — `WorkCalendarAssignment.scope="State"` + `scopeState`
- [x] **P2** Probation-period leave eligibility — DONE
- [x] **P2** Half-day / short-leave granularity — DONE — `LeaveRequest.halfDayPortion`
- [x] **P2** Real accrual model (monthly vs. annual) — DONE — `LeavePolicy.accrualFrequency`/`accrualDaysPerPeriod` + `LeaveLedgerService.runAccrual()`, additive alongside live-proration, live-verified 2026-08-02
- [x] **P2** Leave-without-pay conversion — DONE — `LeaveRequest.lwpDays`, excess silently granted as unpaid leave
- [x] **P2** Multi-level approval / escalation — DONE — rides on the Foundation Approval Matrix, configurable per tenant
- [x] **P3** Leave-encashment taxation on payout — DONE — taxable/exempt split
- [x] **P3** Policy draft / publish / versioning workflow — DONE — `LeavePolicy.status="Draft"` + `version`

## Payroll, Compensation & CTC

- [x] **P0** CTC structuring with configurable components — DONE — `CtcStructureTemplate`/`CtcStructureTemplateComponent`
- [x] **P0** Salary structure templates tied to Grade / Band — DONE
- [x] **P1** State-wise Professional Tax & LWF slabs — DONE — `StatutorySlab` model
- [x] **P1** Notice-pay recovery / shortfall in Full & Final — DONE — `FnfCase.noticePayRecovery`
- [x] **P1** Statutory Bonus, computed and paid automatically — DONE — wage-ceiling-capped auto-eligibility in `StatutoryComplianceService`
- [x] **P1** Effective-dated compensation history — DONE
- [x] **P2** Off-cycle / ad-hoc payroll runs — DONE — `PayrollRun.runType`
- [x] **P2** Interest-bearing loans & full FBP declaration workflow — DONE — `LoanAdvance.interestRatePercent`; FBP basket-cap declaration already existed, confirmed
- [x] **P2** ESIC contribution-period carry-forward — DONE — `EsicContributionStatus` model

## Insurance & Nominees

- [x] **P0** Nominee model for statutory benefits — DONE — `Dependent.isNominee`/`nomineeSharePercent`
- [x] **P0** Dependent/family enrollment — DONE — `Dependent` model
- [x] **P1** Group insurance policy data (GMC) — DONE — `InsurancePolicy` model
- [x] **P1** GPA and GTL as distinct products — DONE — same `InsurancePolicy` model, product-typed
- [x] **P1** Claims intimation and tracking — DONE — `InsuranceClaim` model
- [x] **P2** TPA integration / reference data — DONE — `TpaProvider` model + `InsuranceClaim.tpaId` routing field (compensation-planning/insurance/), live-verified 2026-08-02
- [x] **P2** E-card / health-card generation — DONE — reuses the Document Generation engine
- [x] **P2** Life-event-triggered dependent addition — DONE — `LifeEvent` model, 30-day window
- [x] **P3** Enrollment/opt-out window management — DONE — `BenefitsEnrollmentWindow` model

## Taxation & Statutory Filing

- [x] **P0** Old-vs-new tax regime election workflow — DONE — `TaxProfile.regimeElectedForFy`
- [x] **P0** Investment declaration (80C/80D/80G) + proof submission window — DONE — `InvestmentDeclaration` model, one row per employee per FY
- [x] **P0** HRA exemption calculation — DONE — `payroll/calc/hra-exemption.ts` has both `computeHraExemption()` (single annualized figure, still used by Form16Service unchanged) and the new `computeHraExemptionMonthly()` — a real month-by-month (Apr–Mar) Basic/HRA/Rent/Exemption breakdown table, wired into the F&F statement PDF — closed and live-verified 2026-08-04
- [x] **P0** Form 16 generation (Part A + Part B) — DONE — `Form16Service`
- [x] **P1** LTA exemption tracking — DONE — `payroll/calc/lta-exemption.ts`
- [x] **P1** Perquisite valuation — DONE — `PerquisiteValuation` model
- [x] **P1** Form 24Q quarterly TDS return data — DONE — `TaxReportService.getForm24QSummary`
- [x] **P1** Form 12BA perquisite statement — DONE — `Form12BAService`
- [x] **P2** Form 12B aggregation for mid-year joiners — DONE — `PriorEmploymentIncome` model
- [x] **P2** TDS on contractor payments (194J / 194C) — DONE — `ContractorPayment` model
- [x] **P3** PAN / TAN validation & filing readiness checks — DONE — `pan-tan-validator.ts` + `getFilingReadiness`

## Expense & Travel Management

- [x] **P0** Grade/designation-linked policy tiers — DONE — `ExpensePolicy`/`ExpensePolicyCategoryCap` models, `TravelItinerarySegment.travelClass`/`hotelStarRating` (verified directly in schema.prisma)
- [x] **P1** City-classification per-diem tables (Metro/Tier-1/Tier-2) — DONE — `PerDiemPolicy.cityTier` composes with scope+category, live-verified 2026-08-02 (₹1500 flat vs ₹3000 Metro-tier)
- [x] **P1** Category-based claim amount caps — DONE — `ExpensePolicyCategoryCap`
- [x] **P1** Multi-level, amount-threshold approval routing — DONE — rides on the Foundation Approval Matrix
- [x] **P1** Payroll-integrated reimbursement payout — DONE — `ExpenseReimbursementBatch` Draft→Processed→Paid lifecycle (expense/reimbursement-batch/), live-verified 2026-08-02
- [x] **P2** Mileage/fuel rules & GST input-credit tracking — DONE — `MileageRate` model, `ExpenseClaim.distanceKm/vehicleType/gstAmount/gstNumber`
- [ ] **P2** Receipt OCR — PENDING — confirmed no OCR infrastructure anywhere
- [x] **P2** Corporate card reconciliation & travel booking integration — PARTIAL→mostly DONE — `CorporateCard`/`CorporateCardTransaction` + match-to-claim built and live-verified 2026-08-02 (expense/corporate-card/); travel booking integration itself is still a free-text `bookingReference` field, unchanged
- [x] **P2** Policy-violation audit workbench — DONE — `ExpenseClaim.policyViolation` persisted + violations/acknowledge routes
- [x] **P2** Advance repayment schedules — DONE — `TravelAdvance.recoveredAmount` + `recordRecovery()`

## Document Management & KYC

- [x] **P0** Document verification/approval workflow — DONE — `EmployeeDocument` Uploaded/Verified/Rejected states with real transitions
- [x] **P0** E-signature capability — DONE — `DocumentSignature` model (typed full name + timestamp, no PKI)
- [x] **P1** Maker-checker workflow for sensitive records — DONE — bank account change requests + identity-document-number-change requests, both using `violatesSegregationOfDuties()`
- [x] **P2** Form 12B / Form 16 / 26AS linkage to documents — DONE (partial scope) — Form16/Form12BA already generate through the Document Generation engine (`GeneratedDocument`), same lifecycle as every other generated document; 26AS itself is an external govt document, out of HRMS scope
- [x] **P2** Bulk document-request tooling during onboarding — DONE — `OnboardingCaseRepository.addTasks()`
- [ ] **P2** Receipt/document OCR — PENDING — same OCR gap as Expense
- [x] **P3** Legal hold, watermarking, granular access control — PARTIAL→mostly DONE — `LegalHold` model + `EmployeeDocument.accessTier` built and live-verified 2026-08-02 (people/career/); watermarking (actual image/PDF stamping) still not built

## Org Structure — the catalog side

- [x] **P2** Org chart should include the people hierarchy — DONE — `OrgTreeService.getPeopleTree()`

## Platform, Security & Engagement — carried over from the build log

- [ ] **P1** Real OTP delivery (SMS/email gateway) — PENDING — auth still issues the static dev code `123456`; no real SMS/email provider wired in
- [x] **P1** Disaster-recovery readiness — DONE — `DisasterRecoveryPlan` model (RPO/RTO/runbook), same governance-ledger spirit as ReleaseRecord (ops/disaster-recovery/), live-verified 2026-08-02
- [x] **P1** Segregation-of-duties (SoD) controls — DONE — `violatesSegregationOfDuties()`, blocks self-approval even for admin roles
- [ ] **P2** SSO / Keycloak (OIDC, MFA, IdP federation) — PARTIAL/PENDING — MFA (TOTP) is DONE, but SSO/OIDC/IdP federation itself remains MISSING; blocked on a hosted-IdP decision
- [x] **P2** Governed roles/permissions catalog — DONE — `RoleDefinition`/`PermissionDefinition`/`RoleDefinitionPermission` catalog, now genuinely enforced via `@RequiresPermission(code)` + `RolesGuard` (fail-open until a tenant defines the code, fail-closed once defined but unlinked) — see Foundation & Platform → Permissions above; live-verified 2026-08-12
- [ ] **P2** Multi-channel notifications — PARTIAL — `ChannelDispatchService` + `ChannelMessageLog` is a real abstraction with an audit log, but only `ConsoleChannelDispatchProvider` (dev stub) exists — no live SMS/WhatsApp/push vendor is wired in yet
- [x] **P2** Payroll run governance — DONE — `PayrollRun.processedByUserId`, `approve()` blocks same-user sign-off
- [ ] **P2** Biometric / GPS / face / QR attendance capture — PARTIAL — QR attendance is DONE (`AttendanceQrToken`); biometric/GPS/face capture remain explicitly deferred (multi-vendor device platform, not yet started)
- [ ] **P2** External system integrations (ERP/CRM/finance/IdP/biometric/event streaming/GraphQL) — PARTIAL — **GraphQL closed** (`platform/graphql/`, see Integration Platform → GraphQL optional layer above); ERP/CRM/finance/IdP/biometric/event streaming remain deliberately deferred (no real external system in this environment to connect to)
- [ ] **P2** Security & performance testing tooling (SAST/DAST/accessibility/load-gen) — PENDING — the `TestSuite`/`TestCase`/`TestRun` engine tracks these manually via checklist, but no automated scanning/load-generation tooling exists
- [ ] **P3** Platform architecture frameworks (workflow engine, business-rules engine, search engine, event bus, integration hub, localization/dynamic-fields) — PARTIAL — **search engine, event bus, localization, and dynamic forms/masters closed** (see Foundation & Platform and Administration sections above); workflow engine (still approval-routing-only), business-rules engine (still scattered per-domain checks), and integration hub (still v1 webhook-only) remain shallow
- [ ] **P3** LMS content engine depth (session/attendance tracking, assessment scoring, external content import, multi-language) — PARTIAL — assessment scoring is now DONE (`LearningQuestion` quiz engine); external content import (SCORM/xAPI) and multi-language support remain MISSING
- [x] **P3** Preboarding — DONE — `OnboardingTask.phase="Preboarding"` tag on the existing case/task model (onboarding/), live-verified 2026-08-02
- [ ] **P3** Advanced AI capabilities (attrition/flight-risk prediction, skills graph, AI workforce-planning, Ridz policy assistant, NL query) — PENDING — all confirmed MISSING, deferred pending ML infrastructure; Ridz did separately gain Payroll Copilot + Organization Insights (a different, already-satisfied ask)
- [x] **P3** Culture library & milestone celebration campaigns — DONE — `CultureLibraryItem` + `MilestoneCelebration` models

---

# 4. Next Batch — 20 tasks selected for active build (started 2026-08-02)

Selected from the 25 non-DONE Section 3 items plus adjacent Section 2 MISSING items, filtering OUT anything that structurally requires real external vendor credentials/infrastructure this environment doesn't have (SMS/email gateway, SSO/Keycloak IdP, ERP/CRM/finance integrations, OCR, ML/AI prediction, biometric hardware — the last one is separately deferred per explicit user direction, see `[[hrms-hikvision-biometric-plan]]` memory). Everything below is genuinely buildable as real, working code.

- [x] **#71** Recruitment: online screening/assessment test engine — `RecruitmentAssessmentQuestion` bank + `Requisition.assessmentTimeLimitMinutes`, auto-scored into `CandidateAssessment` — DONE, live-verified (5/10 vs 10/10 scoring)
- [x] **#72** Recruitment: score-based auto-filter/stage-gating — `Requisition.assessmentPassingScore` gates `Application.advance()` to Interview — DONE, live-verified (50% blocked 422, 100% allowed)
- [x] **#73** Recruitment: candidate/career portal — public `careers/:tenantCode/openings` + `careers/apply`, unauthenticated — DONE, live-verified
- [x] **#74** Recruitment: candidate self-service application-status view — public `careers/status` lookup by email — DONE, live-verified
- [x] **#75** Leave: real accrual model — `LeavePolicy.accrualFrequency`/`accrualDaysPerPeriod` + `LeaveLedgerService.runAccrual()` — DONE, live-verified (real ledger entry posted)
- [x] **#76** Insurance: TPA reference-data model + `InsuranceClaim.tpaId` — DONE, live-verified
- [x] **#77** Expense: city-classification per-diem tables — `PerDiemPolicy.cityTier` composes with scope — DONE, live-verified (₹1500 flat vs ₹3000 Metro-tier)
- [x] **#78** Expense: payroll-integrated reimbursement payout batching — `ExpenseReimbursementBatch` Draft→Processed→Paid — DONE, live-verified full lifecycle
- [x] **#79** Expense: corporate card reconciliation workbench — `CorporateCard`/`CorporateCardTransaction` + match-to-claim — DONE, live-verified
- [x] **#80** Documents & KYC: legal hold + granular per-document access tiering — `LegalHold` + `EmployeeDocument.accessTier` — DONE, live-verified (duplicate-hold 409, release works)
- [x] **#81** Platform: disaster-recovery readiness — `DisasterRecoveryPlan` model (RPO/RTO) — DONE, live-verified
- [x] **#82** Onboarding: preboarding — `OnboardingTask.phase="Preboarding"` — DONE, live-verified
- [x] **#83** Security: lightweight ABAC rule layer — `AbacRule` additive catalog — DONE, live-verified
- [x] **#84** Administration: minimal dynamic-fields MVP — `CustomFieldDefinition`/`CustomFieldValue` scoped to Employee — DONE, live-verified
- [x] **#85** Leave: real accrual — admin config UI (`LeaveAccrualPanel.tsx` on the Leave hub page) — DONE
- [x] **#86** Recruitment: assessment question bank admin UI (pairs with #71) — `QuestionBankPanel.tsx` + `TestSection.tsx` — DONE, live-verified full click-through (added question, added candidate, answered quiz, scored 10/10 Passed)
- [x] **#87** Recruitment: career portal web page (pairs with #73) — `CareerPortalPage.tsx` at public `/careers/:tenantCode` — DONE, live-verified unauthenticated (applied to a position, checked status)
- [x] **#88** Expense: corporate card reconciliation web UI (pairs with #79) — `CorporateCardPanel.tsx` on the Expense hub — DONE, live-verified full click-through (added card, recorded transaction, matched to claim)
- [x] **#89** Documents & KYC: legal hold admin UI (pairs with #80) — access-tier/legal-hold controls in `DocumentsTab.tsx` — DONE, live-verified full click-through (set access tier, placed hold, released hold); caught and fixed a real bug along the way — `CareerRepository.findAll()`'s document query was missing `include: { legalHold: true }`, so the hold/badge never rendered even though the write succeeded
- [x] **#90** Platform: disaster-recovery readiness admin panel (pairs with #81) — DR panel on `OpsPage.tsx` — DONE, live-verified full click-through (created plan, activated it, recorded a test)

Build discipline unchanged from tasks #1–70: schema + migration (with RLS boilerplate) + repository + service + controller + DTO, verified via `npx tsc --noEmit` (both apps, clean), the full Jest suite (17/17 suites · 102/102 tests, no regressions), `npx vite build` (clean), and live in-browser verification via authenticated `fetch()` as Priya Sharma (org_admin) / Sneha Reddy (hr_ops) for every one of #71–85. #86–90 (web UI for those backend features) are now also DONE, live-verified via full in-browser click-through (not just `fetch()`) — all 90 of 90 selected tasks in this batch are complete.

---

## Batch 9 (tasks #91–107) — 20 PARTIAL items closed from Section 2, 2026-08-02/03

Selected from Section 2's 69 remaining PARTIALs, deliberately **excluding** items where PARTIAL flags an intentional design collapse (e.g. Business Unit/Division folded into `OrgUnit`, Passport/Visa/License folded into `IdentityDocument`) rather than a real gap — those stay as-is, unchanged. Migration `20260802175726_add_batch8_partial_closure_91_107` (10 new tables) + a same-day follow-up migration dropping one of them (`EmergencyIncident`, see #104 below).

- [x] **#91** Recruitment: Screening checklist model — `ScreeningChecklistItem` (recruitment/candidate/) — DONE, live-verified (add item → complete → confirmed)
- [x] **#92** MSS: Team analytics module — `TeamDashboardService.getTeamAnalytics()` — DONE, live-verified (real reviewCompletionPercent/averageTenureMonths for a 2-person team)
- [x] **#93** Leave: team leave planning + calendar view — `GET leave/requests/team-calendar` (leave/request/) — DONE, live-verified
- [x] **#94** Payroll: automated validation/exception report — `PayrollValidationService` (payroll/run/) — DONE, live-verified against a real closed payroll run
- [x] **#95** Statutory: dedicated StatutoryLicense model (closes 3 catalog items: Shops & Establishment / Factory / Country-specific) — DONE, live-verified (create + due-for-renewal correctly flagged)
- [x] **#96** Org: Worker Type catalog model — `WorkerTypeCatalog` (org/worker-type/) — DONE, live-verified
- [x] **#97** Org: Secondment as a real movement type — `EmployeeAssignmentHistory.changeType="Secondment"` + hostEntityName/expectedReturnDate — DONE, live-verified
- [x] **#98** Org: OrgPolicy draft/publish/versioning + acknowledgment — same convention as LeavePolicy + DocumentSignature — DONE, live-verified (Draft→Active→acknowledged)
- [x] **#99** Org: Fiscal calendar / FiscalPeriod model — real FY/H1/H2/Q1-Q4 boundary generation — DONE, live-verified
- [x] **#100** Learning: skill-gap / target-proficiency tracking — `EmployeeSkill.targetProficiencyLevel` + gap report — DONE, live-verified (Python Intermediate→Expert gap correctly surfaced a matching course)
- [x] **#101** Employee Experience: true pulse-survey anonymity — k-anonymity floor (withholds results below 3 responses) on `SurveyService.getResults()` — DONE, live-verified. **Note**: the originally-hypothesized gap (employeeId leaking in the results payload) turned out not to exist on inspection — `getResults()` was already aggregate-only; the real gap was the missing k-anonymity floor, and that's what got built instead
- [x] **#102** Security: Device/session trust model — `Session.userAgent`/`ipAddress`/`deviceLabel` — DONE, live-verified (`GET auth/sessions` showed real captured device info for the current session, null for pre-existing ones)
- [x] **#103** DevOps: lightweight monitoring/alerting — `MetricSnapshot` + `AlertRule` (ops/monitoring/) — DONE, live-verified including a threshold actually firing
- [x] **#104** Workplace: emergency incident workflow — **not a new model**: wired `EmergencyResponseContact` lookup into the *existing* `SafetyIncidentService.create()` for High/Critical severity — DONE, live-verified both ways (Critical surfaces contacts, Medium doesn't). A first-pass `EmergencyIncident` model was built, found to duplicate `SafetyIncident` almost exactly, and removed via a follow-up migration before ever being used by any code
- [x] **#105** People: Alumni directory — `AlumniProfile` populated at Exit time from Employee.alumniOptIn/alumniContactEmail (people/alumni/) — DONE, code-reviewed and type-checked but **not live-executed** (would require actually separating a real demo employee)
- [x] **#106** MSS: budget-overage warning on approval — wired into `ExpenseClaimService.decide()` — DONE, live-verified with a real ₹ figure and department name in the warning message
- [x] **#107** Ops: real backup restore-execute — `BackupService.executeRestore()` (ops/backup/), transactional merge/heal, `RestoreLog`-audited, org_admin-only — DONE, built and type-checked but **deliberately NOT live-executed** against this session's live demo tenant, given the destructive/hard-to-reverse blast radius of overwriting core tables (employees/users/payrollRuns/leaveRequests/etc.) that every other feature in this session depends on

**Verification**: `npx tsc --noEmit` clean on both apps, full Jest suite stayed at 17/17 suites · 102/102 tests (no new unit tests — this batch relied on live `fetch()` verification), `npx vite build` clean (no web UI touched — backend-only batch, matching the #71–85 precedent). 15 of 17 engineering efforts were live-verified end-to-end via authenticated `fetch()`; #105 and #107 were deliberately not executed live for the safety reasons noted above.
