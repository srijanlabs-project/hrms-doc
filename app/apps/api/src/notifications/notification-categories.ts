/**
 * Notification categories users can switch on/off. Critical ones (someone is waiting on you, compliance, grievances)
 * are always delivered and can't be disabled. A notification's category is derived from its `type` prefix.
 */
export interface NotificationCategory {
  key: string;
  label: string;
  hint: string;
  /** Always delivered; the user can't turn it off. */
  critical: boolean;
}

export const NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  { key: "approvals", label: "Approval requests", hint: "Someone is waiting for your decision", critical: true },
  { key: "requests", label: "Updates on my requests", hint: "Leave, expense, travel and attendance decisions", critical: false },
  { key: "payroll", label: "Payroll & payslips", hint: "Payslip available and payroll notices", critical: false },
  { key: "support", label: "Helpdesk & support", hint: "Ticket updates and replies", critical: false },
  { key: "growth", label: "Learning & performance", hint: "Courses, reviews, certifications", critical: false },
  { key: "community", label: "Community & recognition", hint: "Kudos, milestones, referrals", critical: false },
  { key: "assets", label: "Assets & licences", hint: "Assigned, returned, expiring", critical: false },
  { key: "critical", label: "Compliance & safety", hint: "Always on — grievances, compliance and deadlines", critical: true },
];

export function categoryForType(type: string): string {
  if (/^helpdesk\.grievance\./.test(type) || /^(compliance|contractor|succession)\./.test(type)) return "critical";
  if (/\.(submitted|requested|applied|awaiting)$/.test(type) || /^mss\..*\.requested$/.test(type)) return "approvals";
  const head = type.split(".")[0] ?? "";
  switch (head) {
    case "leave":
    case "expense":
    case "travel":
    case "attendance":
    case "mss":
      return "requests";
    case "payroll":
      return "payroll";
    case "helpdesk":
      return "support";
    case "performance":
    case "learning":
    case "certification":
    case "calibration":
      return "growth";
    case "experience":
    case "recruitment":
      return "community";
    case "asset":
    case "license":
      return "assets";
    default:
      return "requests";
  }
}

export const isCriticalCategory = (key: string) => NOTIFICATION_CATEGORIES.some((c) => c.key === key && c.critical);
