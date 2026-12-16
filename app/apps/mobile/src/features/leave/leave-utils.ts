import { fmtDate, fmtDateShort } from "@/lib/format";

/** Mirrors CreateLeaveRequestDto on the API. */
export const LEAVE_TYPES = ["Annual", "Casual", "Sick", "Comp Off", "Maternity", "Paternity"] as const;
export type LeaveTypeName = (typeof LEAVE_TYPES)[number];
export type HalfDayPortion = "FirstHalf" | "SecondHalf";

export interface LeaveBalance {
  leaveType: string;
  name: string;
  entitlement: number;
  prorated: number;
  consumed: number;
  ledgerNet: number;
  available: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employee: { id: string; legalName: string; employeeCode: string };
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  halfDayPortion: HalfDayPortion | null;
  lwpDays: number;
  reason: string | null;
  status: string;
  approverId: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  /** Present only on the create() response. */
  warning?: string;
}

export interface CreateLeaveInput {
  leaveType: string;
  startDate: string;
  endDate: string;
  halfDayPortion?: HalfDayPortion;
  reason?: string;
}

export interface TeamCalendar {
  entries: { id: string; employeeName: string; leaveType: string; startDate: string; endDate: string; days: number }[];
  overlaps: { firstEmployeeName: string; secondEmployeeName: string; overlapStart: string; overlapEnd: string }[];
}

export const HALF_LABEL: Record<HalfDayPortion, string> = { FirstHalf: "First half", SecondHalf: "Second half" };

/** "22 Dec – 23 Dec 2026", or "24 Dec 2026" for a single day. API dates are UTC-midnight ISO strings. */
export function fmtRange(start: string, end: string) {
  const s = start.slice(0, 10);
  const e = end.slice(0, 10);
  return s === e ? fmtDate(start) : `${fmtDateShort(start)} – ${fmtDate(end)}`;
}

export const fmtDays = (days: number) => `${days} ${days === 1 ? "day" : "days"}`;

/** Tag colours per leave type, drawn from the design-language palette (greens, alert red, status amber/blue). */
export const TYPE_ACCENT: Record<string, { chip: string }> = {
  Annual: { chip: "bg-brand-100 text-brand-800" },
  Casual: { chip: "bg-brand-50 text-brand-700 ring-1 ring-brand-200" },
  Sick: { chip: "bg-red-100 text-red-700" },
  "Comp Off": { chip: "bg-[#fcebc8] text-[#8a5a0b]" },
  Maternity: { chip: "bg-[#dcebfa] text-[#2a62a0]" },
  Paternity: { chip: "bg-[#dcebfa] text-[#2a62a0]" },
};
export const accentFor = (t: string) => TYPE_ACCENT[t] ?? { chip: "bg-brand-100 text-brand-800" };

const ABBR: Record<string, string> = { Annual: "AL", Casual: "CL", Sick: "SL", "Comp Off": "CO", Maternity: "ML", Paternity: "PL" };

/** "Casual Leave (CL)" — mockup-style entitlement name. */
export function entitlementName(b: Pick<LeaveBalance, "leaveType" | "name">) {
  const base = b.name && b.name.trim() ? b.name.trim() : b.leaveType === "Comp Off" ? "Comp Off" : `${b.leaveType} Leave`;
  const abbr = ABBR[b.leaveType];
  return abbr && !base.includes("(") ? `${base} (${abbr})` : base;
}

/** Label used in the leave-type select, e.g. "Casual Leave". */
export const leaveTypeLabel = (t: string) => (t === "Comp Off" ? "Comp Off" : `${t} Leave`);

/** Adds `n` days to a YYYY-MM-DD string (pure calendar math, no timezone drift). */
export function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Inclusive calendar-day count between two YYYY-MM-DD strings. */
export function calendarDays(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}
