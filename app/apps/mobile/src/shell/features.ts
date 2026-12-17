import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { Armchair, Award, Bell, FileBadge, FileText, DoorOpen, History, MapPinned, Banknote, BarChart3, Briefcase, CalendarClock, CalendarDays, ClipboardCheck, FolderOpen, GraduationCap, HandCoins, HeartPulse, IdCard, Landmark, Laptop, LifeBuoy, MessagesSquare, Network, PartyPopper, Plane, Rocket, Scale, ScrollText, ShieldAlert, Star, Target, Timer, UserCog, UserPlus, Users, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { Bootstrap } from "@/lib/api/types";

/**
 * Single source of truth for the "everything else" screens: their routes
 * (code-split, loaded on demand) and where they appear in the More menu.
 * Visibility follows server-provided capabilities, never role names, so a new
 * role needs no app release. Adding a screen = one row here + its file.
 */
export type Gate = "all" | "approver" | "manager" | "hr";
export type GroupKey = "time" | "money" | "support" | "workplace" | "growth" | "engage" | "manager";

export const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "time", title: "Time & schedule" },
  { key: "money", title: "Pay & benefits" },
  { key: "support", title: "Help & documents" },
  { key: "workplace", title: "Workplace & lifecycle" },
  { key: "growth", title: "Growth & learning" },
  { key: "engage", title: "Community" },
  { key: "manager", title: "Manager tools" },
];

export interface Feature {
  to: string;
  title: string;
  subtitle: string;
  group: GroupKey;
  gate: Gate;
  icon: LucideIcon;
  Component: LazyExoticComponent<ComponentType>;
  /** Routable but not listed in the More menu (reached from another screen). */
  hidden?: boolean;
}

const screen = (load: () => Promise<Record<string, unknown>>, name: string) =>
  lazy(() => load().then((m) => ({ default: m[name] as ComponentType })));

export const FEATURES: Feature[] = [
  { to: "/holidays", title: "Holiday calendar", subtitle: "Company holidays & weekly offs", group: "time", gate: "all", icon: CalendarDays, Component: screen(() => import("@/features/time/HolidaysScreen"), "HolidaysScreen") },
  { to: "/roster", title: "My shifts & roster", subtitle: "Shifts, roster and swap requests", group: "time", gate: "all", icon: CalendarClock, Component: screen(() => import("@/features/time/RosterScreen"), "RosterScreen") },
  { to: "/overtime", title: "Overtime", subtitle: "Request and approve overtime", group: "time", gate: "all", icon: Timer, Component: screen(() => import("@/features/time/OvertimeScreen"), "OvertimeScreen") },
  { to: "/timesheets", title: "Timesheets", subtitle: "Submit and approve timesheets", group: "time", gate: "all", icon: ClipboardCheck, Component: screen(() => import("@/features/time/TimesheetsScreen"), "TimesheetsScreen") },
  { to: "/travel", title: "Travel", subtitle: "Trips, itinerary and settlement", group: "money", gate: "all", icon: Plane, Component: screen(() => import("@/features/money/TravelScreen"), "TravelScreen") },
  { to: "/advances", title: "Travel advances", subtitle: "Request and track advances", group: "money", gate: "all", icon: Banknote, Component: screen(() => import("@/features/money/AdvancesScreen"), "AdvancesScreen") },
  { to: "/per-diem", title: "Per-diem claims", subtitle: "Daily allowance claims", group: "money", gate: "all", icon: UtensilsCrossed, Component: screen(() => import("@/features/money/PerDiemScreen"), "PerDiemScreen") },
  { to: "/loans", title: "Loans & advances", subtitle: "Apply and track loans", group: "money", gate: "all", icon: HandCoins, Component: screen(() => import("@/features/money/LoansScreen"), "LoansScreen") },
  { to: "/tax", title: "Tax & declarations", subtitle: "Tax regime and investment declarations", group: "money", gate: "all", icon: Landmark, Component: screen(() => import("@/features/money/TaxScreen"), "TaxScreen") },
  { to: "/benefits", title: "Benefits & insurance", subtitle: "Plans, e-card, claims, equity", group: "money", gate: "all", icon: HeartPulse, Component: screen(() => import("@/features/money/BenefitsScreen"), "BenefitsScreen") },
  { to: "/helpdesk", title: "Helpdesk", subtitle: "Raise and track tickets", group: "support", gate: "all", icon: LifeBuoy, Component: screen(() => import("@/features/support/HelpdeskScreen"), "HelpdeskScreen") },
  { to: "/grievance", title: "Grievances", subtitle: "Confidential grievance cases", group: "support", gate: "all", icon: Scale, Component: screen(() => import("@/features/support/GrievanceScreen"), "GrievanceScreen") },
  { to: "/policies", title: "Company policies", subtitle: "Read and acknowledge policies", group: "support", gate: "all", icon: ScrollText, Component: screen(() => import("@/features/support/PoliciesScreen"), "PoliciesScreen") },
  { to: "/documents", title: "My documents", subtitle: "Documents, letters and e-sign", group: "support", gate: "all", icon: FolderOpen, Component: screen(() => import("@/features/support/DocumentsScreen"), "DocumentsScreen") },
  { to: "/identity", title: "ID & bank details", subtitle: "KYC and bank account changes", group: "support", gate: "all", icon: IdCard, Component: screen(() => import("@/features/support/IdentityScreen"), "IdentityScreen") },
  { to: "/assets", title: "My assets", subtitle: "Assigned assets and licences", group: "workplace", gate: "all", icon: Laptop, Component: screen(() => import("@/features/workplace/AssetsScreen"), "AssetsScreen") },
  { to: "/safety", title: "Health & safety", subtitle: "Report incidents, emergency contacts", group: "workplace", gate: "all", icon: ShieldAlert, Component: screen(() => import("@/features/workplace/SafetyScreen"), "SafetyScreen") },
  { to: "/onboarding", title: "Onboarding tasks", subtitle: "Your joining checklist", group: "workplace", gate: "all", icon: Rocket, Component: screen(() => import("@/features/workplace/OnboardingScreen"), "OnboardingScreen") },
  { to: "/referrals", title: "Referrals & jobs", subtitle: "Refer a friend, internal openings", group: "workplace", gate: "all", icon: UserPlus, Component: screen(() => import("@/features/workplace/ReferralsScreen"), "ReferralsScreen") },
  { to: "/bookings", title: "Desks, rooms & visitors", subtitle: "Book a space, register visitors", group: "workplace", gate: "all", icon: Armchair, Component: screen(() => import("@/features/workplace/BookingsScreen"), "BookingsScreen") },
  { to: "/delegation", title: "Delegate approvals", subtitle: "Cover your approvals while away", group: "workplace", gate: "approver", icon: UserCog, Component: screen(() => import("@/features/workplace/DelegationScreen"), "DelegationScreen") },
  { to: "/org-chart", title: "Org chart", subtitle: "Who reports to whom", group: "workplace", gate: "all", icon: Network, Component: screen(() => import("@/features/workplace/OrgChartScreen"), "OrgChartScreen") },
  { to: "/manager-tools", title: "Manager tools", subtitle: "Budget, transfers, hiring approvals", group: "manager", gate: "manager", icon: Briefcase, Component: screen(() => import("@/features/workplace/ManagerToolsScreen"), "ManagerToolsScreen") },
  { to: "/goals", title: "Goals & OKRs", subtitle: "Track goals and key results", group: "growth", gate: "all", icon: Target, Component: screen(() => import("@/features/growth/GoalsScreen"), "GoalsScreen") },
  { to: "/reviews", title: "Reviews & feedback", subtitle: "Appraisals, 360 feedback, PIPs", group: "growth", gate: "all", icon: Star, Component: screen(() => import("@/features/growth/ReviewsScreen"), "ReviewsScreen") },
  { to: "/checkins", title: "1:1 check-ins", subtitle: "Agendas and notes", group: "growth", gate: "all", icon: MessagesSquare, Component: screen(() => import("@/features/growth/CheckInsScreen"), "CheckInsScreen") },
  { to: "/learning", title: "Learning", subtitle: "Courses, quizzes, certifications", group: "growth", gate: "all", icon: GraduationCap, Component: screen(() => import("@/features/growth/LearningScreen"), "LearningScreen") },
  { to: "/community", title: "Community", subtitle: "Feed and interest groups", group: "engage", gate: "all", icon: Users, Component: screen(() => import("@/features/engage/CommunityScreen"), "CommunityScreen") },
  { to: "/recognition", title: "Recognition & rewards", subtitle: "Appreciate peers, redeem rewards", group: "engage", gate: "all", icon: Award, Component: screen(() => import("@/features/engage/RecognitionScreen"), "RecognitionScreen") },
  { to: "/surveys", title: "Surveys", subtitle: "Share your feedback", group: "engage", gate: "all", icon: BarChart3, Component: screen(() => import("@/features/engage/SurveysScreen"), "SurveysScreen") },
  { to: "/events", title: "Events & wellness", subtitle: "Events, wellness, milestones", group: "engage", gate: "all", icon: PartyPopper, Component: screen(() => import("@/features/engage/EventsScreen"), "EventsScreen") },
  { to: "/attendance-corrections", title: "Attendance corrections", subtitle: "Missed a punch? Request a fix", group: "time", gate: "all", icon: History, Component: screen(() => import("@/features/self/RegularizationScreen"), "RegularizationScreen") },
  { to: "/field-visits", title: "Field visits", subtitle: "Log client visits and on-duty work", group: "time", gate: "all", icon: MapPinned, Component: screen(() => import("@/features/self/FieldVisitsScreen"), "FieldVisitsScreen") },
  { to: "/tax-documents", title: "Form 16 & tax documents", subtitle: "Download annual tax certificates", group: "money", gate: "all", icon: FileBadge, Component: screen(() => import("@/features/self/TaxDocumentsScreen"), "TaxDocumentsScreen") },
  { to: "/letters", title: "Letters", subtitle: "Your offer, confirmation and other letters", group: "support", gate: "all", icon: FileText, Component: screen(() => import("@/features/self/LettersScreen"), "LettersScreen") },
  { to: "/resignation", title: "Resignation", subtitle: "Submit, track or withdraw", group: "workplace", gate: "all", icon: DoorOpen, Component: screen(() => import("@/features/self/ResignationScreen"), "ResignationScreen") },
  { to: "/notification-preferences", title: "Notification preferences", subtitle: "Choose which updates you get", group: "support", gate: "all", icon: Bell, hidden: true, Component: screen(() => import("@/features/self/NotificationPrefsScreen"), "NotificationPrefsScreen") },
];

export function canSee(gate: Gate, caps: Bootstrap["capabilities"]): boolean {
  switch (gate) {
    case "all": return true;
    case "approver": return caps.canApprove;
    case "manager": return caps.isManager || caps.isHr;
    case "hr": return caps.isHr;
  }
}
