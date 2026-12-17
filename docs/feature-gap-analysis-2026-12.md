# Feature gap analysis — Staffsy HRMS vs. the 37-module catalogue (Dec 2026)

Method: four read-only reviews compared every row of the supplied catalogue with the code (API controllers, Prisma models, web routes, mobile screens). **Built** = API plus a usable screen on the natural channel. **Partial** = API only, one channel of two, or a reduced version. **Missing** = no trace. Findings were checked against code, not docs.

## Overall (868 catalogue rows)

| | Built | Partial | Missing |
|---|---|---|---|
| Total | 293 (34%) | 295 (34%) | 280 (32%) |

| # | Module | B / P / M | # | Module | B / P / M |
|---|---|---|---|---|---|
| 1 | Core HR | 17 / 8 / 3 | 20 | Timesheet & projects | 2 / 2 / 15 |
| 2 | Organization | 13 / 7 / 0 | 21 | Probation | 3 / 5 / 2 |
| 3 | Workforce planning | 0 / 6 / 11 | 22 | Lifecycle & mobility | 9 / 4 / 2 |
| 4 | Recruitment / ATS | 14 / 10 / 13 | 23 | Separation & exit | 5 / 11 / 10 |
| 5 | Onboarding | 3 / 9 / 12 | 24 | Contractors | 8 / 3 / 4 |
| 6 | Attendance | 14 / 8 / 6 | 25 | Health & safety | 6 / 4 / 4 |
| 7 | Shift & roster | 8 / 4 / 7 | 26 | Employee self-service | 21 / 12 / 1 |
| 8 | Leave | 15 / 8 / 7 | 27 | Manager self-service | 13 / 7 / 4 |
| 9 | Payroll | 22 / 9 / 10 | 28 | Documents & letters | 5 / 18 / 1 |
| 10 | Statutory & tax | 2 / 20 / 10 | 29 | Workflow engine | 6 / 7 / 10 |
| 11 | Compensation & benefits | 5 / 15 / 4 | 30 | Policy / rules engine | 1 / 7 / 4 |
| 12 | Expense | 8 / 7 / 7 | 31 | Communication | 2 / 8 / 6 |
| 13 | Travel | 5 / 2 / 8 | 32 | Analytics / BI | 4 / 14 / 15 |
| 14 | Performance | 12 / 9 / 10 | 33 | AI | 0 / 4 / 22 |
| 15 | Learning | 10 / 2 / 13 | 34 | Security & privacy | 8 / 13 / 7 |
| 16 | Talent & succession | 9 / 7 / 2 | 35 | Integrations & API | 4 / 10 / 10 |
| 17 | Engagement | 10 / 6 / 5 | 36 | Mobile capabilities | 10 / 6 / 5 |
| 18 | Helpdesk | 10 / 4 / 4 | 37 | SaaS & super-admin | 2 / 13 / 20 |
| 19 | Assets | 7 / 6 / 6 | | | |

Six apps: Employee app exists (web + Android). HR Admin and Manager are role-adaptive views of one web app. Candidate portal is a public careers page only. Payroll & Finance portal and SaaS Super-Admin portal do not exist.

## Tier 1 — blocks real payroll or real customers

1. **Attendance → leave → payroll loss-of-pay is not connected.** Payroll counts only days explicitly marked Absent; unmarked days are paid. No auto-absent, no grace/late/early rule (grace minutes stored but never read), no month lock, no monthly summary.
2. **Statutory output.** UAN/PF/ESIC numbers cannot be entered anywhere. No PF ECR file, EPS/EDLI split, ESIC return, statutory registers. All rates hard-coded, none effective-dated. PT is flat per state, LWF is a report that is never deducted.
3. **TDS.** Monthly TDS is flat and new-regime only, no year-to-date true-up; declarations, proofs, HRA exemption and previous-employer income do not feed it. Form 16 is an estimate; Form 24Q is totals only (no FVU file). Web has no declaration/Form 16 screens.
4. **Payroll controls.** No reversal/re-open, simulation, month-on-month comparison, true off-cycle run, overtime/shift allowance, reimbursement-in-payroll, multi-entity payroll, journal, or registers. Arrears skip PF/ESIC/TDS.
5. **Notification delivery.** Email/SMS/WhatsApp/push go to a stub that only logs (SMTP/MSG91 are wired for sign-in codes only). No templates, scheduling, audience targeting.
6. **Exit management.** No exit checklist or clearances (IT/finance/admin/asset), notice buyout, exit interview, knowledge transfer. Resignation has no web screen and approving it does not start separation. (F&F and gratuity are built.)
7. **Letters.** No template-authoring screen or seeded templates; plain-text output (no PDF/letterhead); 6 placeholders; no bulk generation; nothing auto-generated on promotion/transfer; employees cannot request certificates; offers have no generated letter or candidate e-acceptance.

## Tier 2 — needed to sell it as a SaaS product

8. **Commercial layer.** No plans, entitlements, billing, GST invoices, renewals, usage metering, tenant list/edit/suspend/offboard, super-admin portal (tenant creation sits behind one shared key). Feature flags exist but nothing reads them.
9. **Approval engine.** Matrix wired into leave/expense/requisition only; others hard-wired. No escalation, reminders, deadlines, parallel steps, location routing, bulk or auto-approval. ABAC rules editable but not enforced. Web approvals inbox is leave-only.
10. **Data protection.** PAN/Aadhaar stored in plain text; no erasure / DPDP request flow; no SSO, IP allow-list, enforced MFA or recovery codes; backups are JSON snapshots; no residency control.
11. **Multi-entity.** Legal entities have no PAN/TAN/PF code and employees are not linked to one; locations are not assigned to employees.
12. **Employee master edits.** No edit after creation for name/phone/DOB; dependents, tags, confidential notes, bulk updates, custom-field values on the profile, per-field history view missing.
13. **Leave model.** 6 fixed types, no custom/marriage/bereavement/adoption/restricted-holiday/hourly types, no statutory maternity rules, no lapse, no modification.

## Tier 3 — completeness and competitiveness

- **Web/mobile parity:** attendance regularization, resignation, asset requests, exit approvals are mobile-only; web home partly hard-coded; managers cannot raise requisitions, give interview feedback, or make probation/compensation recommendations; many admin APIs have no screen (document verification queues, manpower plans, interview panels/scorecards, vendors, recruitment/payroll analytics, insurance admin, contractor payments, safety extras, succession review cycles, alumni).
- **Workforce planning** essentially absent (manpower plan API has no UI and filled-headcount is never updated).
- **Recruitment:** no JD templates, resume parsing, job-portal integration, candidate email/SMS, candidate portal login, campus campaigns, SLA, cost-per-hire.
- **Onboarding:** fixed 4-task self-attested checklist; no owners/due dates, joining forms, agreement, ID card, 30-60-90, feedback, analytics.
- **Timesheets:** no clients, projects, billable hours, utilisation, costing.
- **Performance:** no cycle entity, KRA/KPI, goal cascading, mid-year, acknowledgement, appeals, linkage to increments.
- **Learning:** no sessions/calendar, SCORM/xAPI, video, feedback, budget, gamification.
- **Analytics:** payroll/recruitment analytics have no screen; CSV only (no PDF/scheduled/drill-down); custom reports cover 3 entities.
- **AI:** keyword matcher, read-only, web only; 22 of 26 items absent.
- **Integrations:** no Tally/ERP/calendar/IdP/job-portal/e-sign/BGV vendors, no API keys, no global rate limit.
- **Mobile:** Android only; no iOS, digital ID card, deep links, multi-language, dark mode; push is polling (by design, no Google services).
- **Localization:** translation admin exists but neither web nor mobile uses it.
- **Contractors:** no attendance, timesheets, work permits, analytics. **Assets:** no barcode/QR, warranty, depreciation, transfer, exit clearance. **Helpdesk:** no attachments, service catalogue, whistleblower channel, analytics.

## What is strong
Tenant isolation (Postgres RLS), audit logging, sessions/MFA, webhooks, biometric ingest, geofenced mobile attendance with offline queue, leave policy/accrual/approval, F&F and gratuity, loans, ESOP, insurance (API), grievances, surveys, recognition/rewards, assets core, 1:1s/360/goals, succession/9-box, documents with versioning and acknowledgements, mobile employee/manager experience.
