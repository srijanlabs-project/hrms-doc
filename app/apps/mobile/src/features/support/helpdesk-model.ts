import { fmtDate } from "@/lib/format";

export type Queue = "HR" | "IT" | "Admin" | "Finance";
export type Priority = "Low" | "Medium" | "High" | "Urgent";
export type TicketStatus = "Open" | "Assigned" | "InProgress" | "Resolved" | "Closed";

export interface Ticket {
  id: string;
  queue: Queue;
  category: string;
  subject: string;
  description: string;
  priority: Priority;
  status: TicketStatus | string;
  isEscalated: boolean;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  satisfactionRating: number | null;
  createdAt: string;
  updatedAt: string;
  assignedAgent: { id: string; legalName: string } | null;
}

export interface TicketComment {
  id: string;
  authorUserId: string;
  body: string;
  createdAt: string;
}

export interface TicketDetail extends Ticket {
  comments: TicketComment[];
}

export interface Article {
  id: string;
  queue: Queue | string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export const QUEUES: { value: Queue; label: string; hint: string }[] = [
  { value: "HR", label: "HR", hint: "Leave, policies, pay and people questions" },
  { value: "IT", label: "IT", hint: "Laptop, access, software and network" },
  { value: "Admin", label: "Admin", hint: "Facilities, travel, supplies and ID cards" },
  { value: "Finance", label: "Finance", hint: "Reimbursements, payroll and tax" },
];

export const CATEGORIES: Record<Queue, string[]> = {
  HR: ["Leave & attendance", "Payroll & payslip", "Policy question", "Documents & letters", "Benefits", "Other"],
  IT: ["Laptop / hardware", "Software & access", "Email & accounts", "Network / VPN", "Other"],
  Admin: ["Facilities", "Travel & transport", "Stationery & supplies", "ID card / access card", "Other"],
  Finance: ["Reimbursement", "Salary & deductions", "Tax & Form 16", "Loans & advances", "Other"],
};

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "Low", label: "Low: whenever convenient" },
  { value: "Medium", label: "Medium: normal" },
  { value: "High", label: "High: blocking my work" },
  { value: "Urgent", label: "Urgent: critical issue" },
];

export const queueLabel = (q: string) => QUEUES.find((x) => x.value === q)?.label ?? q;

export const statusLabel = (s: string) => (s === "InProgress" ? "In progress" : s);

export const statusTone = (s: string): "blue" | "amber" | "green" | "gray" =>
  s === "Resolved" ? "green" : s === "Closed" ? "gray" : s === "InProgress" || s === "Assigned" ? "blue" : "amber";

export const priorityTone = (p: string): "red" | "amber" | "gray" => (p === "Urgent" ? "red" : p === "High" ? "amber" : "gray");

export const isActive = (t: Pick<Ticket, "status">) => t.status !== "Resolved" && t.status !== "Closed";

/** SLA tag for an active ticket; null when no SLA applies or the ticket is done. */
export function slaTag(t: Ticket, now = Date.now()): { label: string; tone: "red" | "amber" | "gray" } | null {
  if (!isActive(t)) return null;
  const due = t.dueAt ? new Date(t.dueAt).getTime() : null;
  if (t.isEscalated || (due !== null && due < now)) return { label: "SLA breached", tone: "red" };
  if (due === null) return null;
  const hours = (due - now) / 3_600_000;
  if (hours < 1) return { label: "Due within the hour", tone: "amber" };
  if (hours < 24) return { label: `Due in ${Math.floor(hours)}h`, tone: "amber" };
  return { label: `Due ${fmtDate(t.dueAt, { day: "numeric", month: "short" })}`, tone: "gray" };
}

/** First readable line of an article body, for list previews. */
export const preview = (body: string, max = 90) => {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};
