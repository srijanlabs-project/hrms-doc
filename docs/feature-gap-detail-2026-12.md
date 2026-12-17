# Staffsy HRMS — full list of PARTIAL and MISSING features (Dec 2026)

Companion to `feature-gap-analysis-2026-12.md` (tiers and tallies). Legend: **P** = partial (what exists → what is absent), **M** = missing entirely. "Mobile-only" / "API-only" = no screen on the other channel.

## 1 Core HR
- P Contact info — email/mobile/name/DOB can only be set at creation; no edit afterwards (addresses are editable)
- P Family / dependents — API only, no screen on web or mobile
- P Employee classification — worker type exists; only writable via org-assignment API, no screen, no conversion history
- P Statutory info — PAN/Aadhaar done; UAN, PF and ESIC numbers cannot be written through any API or screen
- P Document verification — verify/reject APIs exist, nothing calls them (same for bank, ID and sensitive-field change-request queues except bank)
- P Document expiry reminders — daily job covers ID documents and contractor contracts; employee documents have no expiry field
- P Custom fields — definitions and builder exist; profile does not show or edit the values
- P Field-level data audit — before/after stored, but recorded in only ~5 places in people; no per-field history view
- M Employee tags · M Confidential HR notes · M Bulk updates (only bulk create/import)

## 2 Organization
- P Departments + sub-departments — API supports hierarchy; creation only via the import wizard
- P Multi-company — Company built; legal entities API-only, no PAN/GSTIN/PF code, employees not linked to an entity
- P Locations — only an org-unit type; employees are not assigned to a location
- P Org chart — web is a static nested list; mobile has a collapsible chart
- P Position management — manual status only; no budget, occupied/vacant counts or link to requisitions/employees
- P Workforce categories — API only
- P Working calendar per location — scoped by tenant/entity/department/state, not location
- P Fiscal year — start month built; fiscal-period API has no screen

## 3 Workforce planning (0 built)
- P Manpower planning and headcount planning — manpower-plan API only, no screen
- P Vacancy management — manual toggle on a position
- P Budget approval — API only
- P Actual vs planned headcount — filled-headcount is never updated; requisitions not linked to plans
- P Actual vs budgeted cost — only expense budgets, not workforce cost
- M Position budgeting · M Forecasting · M Demand planning · M Supply planning · M Replacement planning · M Workforce cost planning · M Scenario planning · M Utilization · M Capacity planning · M Span of control · M Restructuring simulation

## 4 Recruitment / ATS
- P Job posting — careers page or internal board only; no channels, no JD field on a requisition
- P Agency portal — vendor master and attribution API only; no agency login or screen
- P Duplicate detection — only a unique email constraint
- P Screening questionnaires — checklist API only
- P Interview panel management — API only
- P Scorecards — API only
- P Candidate portal — public status lookup by email; no login, no document upload
- P Digital offer acceptance / e-sign — admin records accept/decline manually; candidate has no step
- P Background verification — one manual record per offer; no vendor
- P Recruitment analytics — API only
- M JD templates · M Job-portal integration · M Resume parsing · M Video-interview integration · M Candidate email/SMS · M Salary negotiation · M Offer-letter generation · M Candidate document collection · M Campus/bulk campaigns · M Recruitment SLA · M Cost per hire · M Candidate experience survey · M AI candidate matching

## 5 Onboarding
- P Preboarding portal — new hire sees their case; the API to add tasks has no screen
- P Joining checklist — fixed 4 tasks, no templates or per-worker-type variants
- P Document submission — "Upload X" tasks are ticked, not tied to a real upload
- P Document verification — unwired (see module 1)
- P Appointment letter — generic letter engine, not linked to onboarding, no category
- P Digital signatures — typed-name sign only; no eSign/DSC
- P Asset allocation — asset module built, not linked to onboarding
- P Induction — one checklist item
- P Buddy assignment — free-text task title
- M Digital joining forms · M Employment agreement · M IT provisioning (title only) · M ID card generation · M Manager-introduction tasks · M Mandatory-training linkage · M Department introduction · M Joining-day schedule · M Task owners/due dates · M 30-60-90 plans · M Onboarding feedback · M Onboarding analytics

## 6 Attendance
- P Web punch — web only self-marks Present/Absent/HalfDay or scans QR; timestamped punch is mobile only
- P Facial recognition — selfie stored, no face matching
- P Remote / WFH — geofence exemptions only; no WFH request or policy
- P Grace period — stored on shift, never read
- P Half-day rules — hard-coded threshold, not configurable
- P Auto daily/monthly calculation — daily first-in/last-out only; no monthly summary or loss-of-pay engine
- P Exceptions — geofence flags only; missing punches not detected
- P Reports — month and team cards only; no register or export; attendance not in custom reports
- M Late coming · M Early leaving · M Break management · M Attendance locking · M Reminders/notifications · M Attendance analytics
- Mobile-only: regularization and approval, field visits, client-site attendance

## 7 Shift & roster
- P Weekly off — per-date weekend rows only; no recurring rule
- P Bulk allocation — per-employee rotation only
- P Shift change approval — swaps only; no employee-initiated change
- P Auto-rostering — rotation patterns only; no demand/skill/coverage logic
- M Split shifts · M Shift allowances · M Coverage rules · M Conflict detection · M Rest-period validation · M Shift notifications on publish · M Shift analytics

## 8 Leave
- P Leave types — fixed 6; tenants cannot add types
- P Lapse — carry-forward cap only; no expiry entry
- P Leave without pay — auto-conversion, informational only
- P Maternity / paternity — type names only; no statutory duration or eligibility
- P Negative balance — auto-LWP only; no allow-negative setting
- P Conflict detection — own-request overlap only; no team/coverage clash
- P Analytics — generic custom report only
- M Modification of approved leave · M Hourly leave · M Adoption · M Bereavement · M Marriage · M Sabbatical · M Restricted holidays

## 9 Payroll
- P Commission — only a Bonus/Incentive/Variable type; no rules or slabs
- P Arrears — read API only; added to net pay, skipping PF/ESIC/TDS
- P Minimum-wage validation — separate compliance check, not in the run
- P Off-cycle — recomputes everyone; no employee/component selection
- P Validation / anomaly checks — 4 advisory checks, not shown in web
- P Locking — no re-open and no period lock
- P Bank integration — bank CSV and advice letters only; no bank API or payment-status reconciliation
- P Audit trail — processed/approved-by only; no per-change audit
- P Dashboard — cost-trend APIs exist, no screen
- M Overtime payment · M Shift allowance · M Reimbursement via payroll · M Multi-company payroll · M Simulation · M Month-on-month comparison · M Reversal · M Payroll journal · M Cost-centre allocation (F&F only) · M Salary/PF/ESIC registers

## 10 Indian statutory & tax
All rates are hard-coded; no effective-date versioning anywhere.
- P EPF — 12% of basic capped at ₹15,000; no uncapped/voluntary option
- P UAN — a field only
- P ESIC — hard-coded rates and ceiling; half-year lock-in is real
- P Professional tax — flat per state; no tiers, no February variance, no slab screen
- P LWF — report only; never deducted
- P Income tax / TDS — gross×12, new regime only, no year-to-date true-up, ignores declarations
- P Tax regime selection — stored, payroll ignores it
- P Investment declaration — 80C/80D/80G/rent/LTA; web only inside the employee profile, mobile has a screen
- P Proof submission — field exists, no upload screen
- P HRA exemption — computed only for Form 16
- P Previous employment income — API only; feeds Form 16 not TDS
- P Form 16 — templated estimate, not Part A/B; mobile screen only
- P Form 24Q — quarterly totals JSON; no screen, no FVU file
- P Gratuity — inside F&F only; no provisioning
- P Statutory bonus — eligibility check only; no payout
- P Minimum wages — check only
- P Labour-law compliance — generic tasks; licences API has no screen
- P Contractor compliance — no dedicated engine
- P Compliance audit — task evidence file only
- M EPS split · M EDLI and admin charges · M PF ECR file · M ESIC reports/returns · M Proof verification (nothing sets Verified) · M Form 12BB (only 12BA perquisites) · M Maternity-benefit compliance · M Statutory registers · M POSH compliance · M Rule versioning by effective date

## 11 Compensation & benefits
- P Salary bands — min/max on grade; no compa-ratio or enforcement
- P Merit increment — proposed basic only; no matrix, budget pool or performance link
- P Promotion compensation — not linked to the comp cycle
- P LTI / ESOP — grants and vesting; no exercise ledger
- P Retention / joining bonus — generic payout item
- P Medical, dependent, life, accident insurance — API and mobile; no web admin screen; dependents deferred
- P Insurance enrolment and benefit claims — API and mobile only; no web adjudication
- P Meal / transport — generic flex allowance only
- M Salary benchmarking · M Retirement benefits · M Total rewards statement · M Pay equity analysis

## 12 Expense
- P Categories — hard-coded list of 7
- P Mileage — rate applied server-side; no admin screen
- P Expense advance and settlement — travel advance only
- P Policy violations — warn-only; workbench API has no screen
- P GST info — captured, not validated, no input-credit logic
- P Payment — mark-paid and batch APIs; no web batch screen, bank file or payroll hook
- M OCR · M Medical reimbursement · M Mobile reimbursement (only "Other") · M Multi-currency · M Payroll integration · M Accounting integration · M Analytics

## 13 Travel
- P Policy — warn-only class/hotel check
- P Itinerary — manual segments only
- M Flight, hotel, cab booking · M Visa · M Passport · M Travel insurance · M Travel desk · M Analytics

## 14 Performance
- P Cycles — only a year on goals/appraisals; no cycle entity or windows
- P SMART goals — title, description, weight, due date
- P Weightage — field exists, doesn't feed rating
- P Continuous feedback — check-ins and 360 only; no ad-hoc feedback
- P Peer assessment — via 360 only
- P Rating scales — fixed 1–5
- P Appraisal approval — single finalize step
- P Discussion — 1:1 check-ins only
- P History — per-year list
- M KRA/KPI · M Goal cascading · M Customer feedback · M Mid-year review · M Employee acknowledgement · M Appeals · M Promotion recommendations · M Increment recommendations (comp cycle not linked) · M Analytics

## 15 Learning
- P Nomination — admin assign or self-enrol; no manager nomination
- P Self-paced — course is title/hours/tags; no content or progress
- M Training calendar · M Approval · M Instructor-led · M Webinar · M SCORM · M xAPI · M Video · M Feedback · M Attendance · M Budget · M External training · M Gamification · M Analytics

## 16 Talent & succession
- P Talent profiles (no unified profile) · P Career paths (per-person plans) · P Talent pools (recruitment pool only) · P Internal mobility (in recruitment, not linked) · P Talent review meetings (API only) · P Retention planning (risk only, no actions) · P Talent analytics (API only)
- M Mentorship · M Career aspirations

## 17 Engagement
- P Department announcements — no audience/department targeting
- P Birthdays and anniversaries — mobile view; no web screen
- P Anonymous feedback — anonymous surveys only; no standing channel
- P Wellness — programme enrolment only
- P Engagement analytics — per-question average only
- M eNPS · M Suggestion box · M Polls · M Employee assistance · M Sentiment analysis

## 18 Helpdesk
- P Categories (free text) · P FAQ (articles only) · P HR chatbot (keyword stub, web only) · P Confidential requests (grievance model only) · P Escalation (flag set by nightly sweep)
- M Attachments · M Service catalogue · M Whistleblower/anonymous channel · M Analytics

## 19 Assets
- P Categories (hard-coded) · P Requests and approval (mobile only; HR fulfil has no screen) · P Condition (at return only) · P Repair (no vendor/cost) · P Lost/damaged (audit findings only)
- M Barcode/QR · M Transfer between employees · M Warranty · M Depreciation · M Exit clearance · M Analytics

## 20 Timesheets & projects
- P Project master — exists as a cost centre but timesheets don't reference it · P Weekly timesheets — weekly roll-up, daily submission
- M Client master · M Project allocation · M Tasks · M Billable/non-billable · M Period locking · M Reminders · M Resource scheduling · M Availability · M Utilization · M Project costing · M Client billing export · M Bench · M Profitability · M Analytics

## 21 Probation
- P Policy (no master or default duration) · P Reminders (employee only, not HR/manager) · P Confirmation approval (HR decides directly; no manager step) · P Confirmation/extension letters (generic engine only)
- M Probation goals · M Probation review forms · (web screen is HR-only; no manager or employee view)

## 22 Lifecycle & mobility
- P Employment conversion (no history, approval or letter) · P Contract expiry alerts (employee only, HR not alerted) · P Rehire (flag only, no flow) · P Lifecycle letters (not auto-generated)
- M Location change · M International assignment

## 23 Separation & exit
- P Resignation, approval, withdrawal — mobile only; approval doesn't start separation
- P Notice period — one tenant-wide setting; notice-pay recovery typed by admin
- P Termination and retirement — reason code only; no workflow or retirement-age handling
- P Relieving, experience, service certificates — generic text templates
- P Alumni portal — profile auto-created; nothing calls it
- P Rehire eligibility — flag with no editor
- M Notice buyout · M Early release · M Exit checklist · M Knowledge transfer · M Asset clearance · M IT clearance · M Finance clearance · M Admin clearance · M Exit interview · M Exit survey

## 24 Contractors
- P Billing (payments + TDS API, no screen) · P Site deployment (string only, no history) · P Access (timestamps only)
- M Attendance · M Timesheets · M Work permits · M Analytics · (no contractor mobile screen)

## 25 Health & safety
- P Near-miss (no type) · P Investigation (single notes field) · P Emergency management (directory + drills; no alert broadcast) · P Welfare schemes (wellness only)
- M Safety training · M Return-to-work · M Workplace accommodation · M Safety analytics

## 26 Employee self-service
- P Dashboard (web partly hard-coded) · P Attendance (web has no regularization/field visits) · P Clock in/out (web self-mark only) · P Salary structure (no "my CTC" view) · P Tax (no Form 16 on web) · P Assets (request/return mobile only) · P My requests (read-only list) · P My approvals (web leave only) · P Directory (web link is in HR nav) · P Holidays (web admin section only) · P Resignation (mobile only) · P AI assistant (web stub only)
- M Request letters (no employee endpoint)
- Quirk: web `/team` is not in the sidebar

## 27 Manager self-service
- P Team leave calendar (web shows own leave only) · P Attendance approvals (mobile only) · P Shift management (HR-only; managers approve swaps) · P Hiring requests (managers approve, cannot raise) · P Interview feedback (HR-only controller) · P Team analytics (4 tiles) · P Exit approvals (mobile only)
- M Training nomination · M Manager onboarding tasks · M Manager probation reviews · M Manager compensation recommendations

## 28 Documents & letters
- P Categories (fixed list) · P Templates (API only; no authoring screen, none seeded) · P Placeholders (6 fixed fields) · P Every letter type (offer, appointment, confirmation, promotion, increment, transfer, warning, experience, relieving, salary and employment certificates, NOC — engine has 6 categories, plain-text output, no PDF/letterhead/signature, one at a time, no triggers) · P Approval before issue · P Digital signature (typed name only) · P Access control (HR-only repository)
- M Bulk letter generation

## 29 Workflow engine
- P Visual builder (form-based rule list) · P Conditional (grade/designation/amount only) · P Maker-checker (self-approval block only) · P Substitute approver (dated delegation only) · P Withdrawal (per-domain) · P Audit (no view) · P Central inbox (mobile aggregates 7 kinds; web leave only)
- M Parallel · M Location-based · M Auto-approval · M Escalation · M SLA · M Reminders · M Resubmission · M Bulk approval · M Effective-dated versioning · M Simulation
- Matrix is wired only into leave, expense and requisitions; other modules hard-wire manager approval

## 30 Policy / rules engine
- P Policy builder, eligibility, conditional rules (separate per-domain screens, no generic engine) · P Grade/location/employment/company policies (grade, designation, department only) · P Effective dates and versioning (not generic) · P Audit (generic log only)
- M Formula builder · M Exceptions · M Simulation · M Conflict detection

## 31 Communication
- P Email and SMS (sign-in codes only) · P WhatsApp (none real) · P Push (polling + local notifications; no FCM by design) · P Event-based (in-app only) · P Delivery tracking (against the stub) · P Read receipts (notifications only) · P Emergency broadcast (a category, no forced multi-channel send)
- M Templates · M Scheduled · M Personalized · M Targeted · M Bulk · M Digest
- Email/SMS/push/WhatsApp dispatch is bound to a console stub and no business module calls it

## 32 Analytics / BI
- P Demographics/diversity (gender, department) · P Joining (via headcount trend) · P Tenure (average) · P Recruitment and time-to-hire (API only) · P Payroll and employee cost (API only) · P Attendance and leave (today's counts) · P Succession (API only) · P Custom report builder (3 entities, equality filters, no joins/aggregates) · P Export (CSV only) · P Visualisation (KPI cards, one bar chart)
- M Retention · M Cost per hire · M Overtime · M Compensation · M Performance · M Learning · M Engagement · M Productivity · M Forecasting · M Budget variance · M Scheduled reports · M Drill-down · M Dashboard customization · M PDF export · M Historical snapshots

## 33 AI (0 built)
- P HR, payroll, recruitment assistants and conversational analytics — one keyword-matching stub; read-only; web only
- M Policy assistant · M JD generator · M Resume summarisation · M Interview questions · M Onboarding assistant · M Learning recommendations · M Goal and appraisal assistants · M Feedback and survey summarisation · M Expense extraction · M Payroll and attendance anomaly detection · M Forecasting · M Report generation · M Workflow recommendations · M Document extraction · M Knowledge search · M Agent automation · M Human-review controls · M AI audit trail · M AI data governance

## 34 Security & privacy
- P ABAC (editable, not enforced) · P Custom-role permissions (~29 routes use them) · P Field-level (hard-coded redaction) · P Record-level (coded per service) · P Device management (no trust/block) · P Encryption at rest (bank and MFA only; PAN/Aadhaar plain text) · P Login history (success only, no screen) · P Data masking · P Retention (documents only) · P Backup (JSON snapshot, not full/PITR) · P Disaster recovery (plan records, no failover) · P Security monitoring · P Privileged access (no just-in-time or approval) · P Compliance evidence
- M SSO · M Password policy (login is OTP-only) · M IP restrictions · M Data deletion/erasure · M Privacy (DSAR) requests · M Vulnerability management · M Data residency · also: MFA is opt-in, no enforcement, no recovery codes

## 35 Integrations & API
- P API auth (session cookie only; no API keys/OAuth) · P Rate limiting (some routes only) · P API logs (webhook log only) · P Banking (bank-advice file) · P Email (SMTP for sign-in only) · P E-signature (in-app only) · P Background verification (internal record) · P Data export (on demand, not scheduled) · P Monitoring (webhook log) · P Retry (manual redeliver + one retry; no backoff/dead-letter)
- M ERP · M Accounting (Tally/SAP) · M Calendar · M Job portals · M Insurance · M Learning platforms · M Identity provider · M Teams/Slack/WhatsApp · M CRM · M Developer sandbox

## 36 Mobile
- P Biometric login (app-lock gate, not sign-in) · P Offline (punch queue only) · P Push (polling) · P Document viewer (download/share, no in-app viewer) · P Accessibility (some aria, nothing systematic) · P Responsive web (drawer nav)
- M iOS · M Digital employee ID card · M Deep linking · M Multi-language · M Dark mode

## 37 SaaS & super-admin
- P Tenant management (create only; no list/edit/suspend/delete) · P Provisioning (shared key; first admin only; no seeding/welcome email; unaudited) · P White labelling (logo, favicon, colour) · P Feature flags (CRUD but nothing reads them) · P Demo environment · P Storage quotas (one global setting) · P Tenant backup/restore (admin JSON) · P Tenant data export · P System health · P Release management (manual ledger) · P Localization (admin only; web and mobile don't use it) · P System audit (tenant log only) · P Audited support access (tenant-side proxy login)
- M Dedicated environment · M Custom domains · M Custom login pages · M Subscription plans · M Per-employee / module / usage pricing · M Feature entitlements · M Free trial · M Billing · M Payment gateway · M GST invoicing · M Renewal · M Upgrade/downgrade · M Usage monitoring · M Customer health dashboard · M Vendor support admin · M Tenant offboarding · M Maintenance notifications · M Configuration migration

## The six applications
- Employee app — exists (web + Android)
- HR Admin portal — role-adaptive view only
- Manager portal — role-adaptive view only
- Candidate & Onboarding portal — public careers page + status lookup only; no signed-in portal, no pre-joining experience
- Payroll & Finance portal — absent (no payroll/finance role)
- SaaS Super-Admin portal — absent
