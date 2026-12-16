# Staffsy mobile — screen mockups (reference)

Companion to `mobile-design-language.webp` (palette, type, components). This is a written spec of the 10-screen mockup board the product owner supplied on 2026-12-15 (the board's image itself was not saved to disk). Product label on the mockups: **HRMS — Employee Portal**, green leaf logo.

Shared look: warm cream background (#FFF9EF) with a soft light-green gradient wave in the top-right corner; frosted-glass white cards/rows; green primary buttons (#6B8F3A, subtle gradient, fully rounded corners ~14–16px); Inter; thin line icons. Sub-screens have a header with a **back chevron on the left and a left-aligned title**; no heavy divider. Phone status bar is light.

| # | Screen | Layout |
|---|---|---|
| 1 | **Login** | Leaf logo + "HRMS / Employee Portal" top-left. "Welcome Back" (H1) / "Sign in to your account". Frosted inputs with leading icons (user, lock + eye toggle). Wide green **Login** button. "Forgot Password?" text link centred below. *(Our backend is OTP-only for now: show company code + email, then the code step, in the same styling. A password field appears only when password login exists.)* |
| 2 | **Home** | Hamburger (left) and bell with red dot (right). Avatar + "Hi Rahul 👋" + "Good to see you back!". 2-column grid of frosted tiles, icon above label: **Apply Leave, Attendance, Payslip, Reimbursement, My Requests, Directory**. Below: **This Month** card with three stats — Present (22), Leave (2, accent-coloured), Absent (0) — separated by thin dividers. |
| 3 | **Attendance** | Back + title. Large circular frosted clock disc: "Today, 15 Dec", big "09:41 AM", green pill "✓ Checked In". Two side-by-side buttons: **Check In** (filled green, icon above label) and **Check Out** (light/frosted). Card of rows: In Time 09:41 AM · Out Time -- · Work Duration --. |
| 4 | **Apply Leave** | Back + title. Fields with labels above: Leave Type (select, "Casual Leave"), From Date (calendar icon, "16 Dec 2026"), To Date, Reason (multi-line, "Family function"). Full-width green **Submit Request**. |
| 5 | **Leave Balance** | Back + title. Donut ring: big "16" + "Days Available" in the centre; legend with dots — Used 6 Days, Approved 2 Days, Available 16 Days. "Leave Entitlement" card: rows with icon + name + days — Casual Leave (CL) 8, Sick Leave (SL) 8, Earned Leave (EL) 12, Comp Off 4. |
| 6 | **Payslip** | Back + title. Month stepper pill "‹ Dec 2026 ›". Card with document icon, "Net Pay", big **₹1,24,500**. Rows: Gross Salary ₹1,50,000 · Deductions ₹25,500 · **Net Pay ₹1,24,500** (bold). Full-width green **Download Payslip** with download icon. |
| 7 | **Reimbursement** | Back + title. Segmented pill **Apply | My Claims**. Claim Type (select, "Travel Expense"), Amount (₹), Date (calendar), Description. "📎 Add Bill / Receipt" with an attached-file chip (icon, name "Travel_Bill.pdf", size "1.2 MB", × to remove). Green **Submit Claim**. |
| 8 | **My Requests** | Back + title. Filter pills **All | Leave | Claims | Others**. Frosted cards: leading icon, title ("Casual Leave" / "Reimbursement"), subtitle (dates, or "₹4,250 · Travel Expense"), status tag at right (Approved green · Pending amber · Rejected red), chevron. |
| 9 | **Directory** | Back + title. Search field "Search by name, department…". Rows: avatar photo, name, department; phone icon at right. |
| 10 | **My Profile** | Back + title, ✎ edit pencil at right. Large avatar centred over the gradient, name ("Rahul Prakash"), employee code ("EMP1045"). Frosted rows with icon, small label, value, chevron: Department, Designation, Email, Phone. |

## Mapping to our app
- Role-adaptive bottom tabs stay (Home · Attendance · Leave · Approvals-or-Payslips · More); the mockups don't show tabs.
- Attendance keeps the **geofence + server-side location check** (see `docs/design` is visual only — behaviour is unchanged): the "Check In / Check Out" buttons are the punch buttons; only the valid next direction is enabled.
- "My Requests" is a unified list over leave + expense + travel/others (`GET ess/requests/mine`).
- Anything beyond these screens (approvals, team, expenses list, notifications, settings) must use the same tokens/components.
