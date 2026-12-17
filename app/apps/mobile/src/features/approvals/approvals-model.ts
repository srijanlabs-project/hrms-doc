import { ApiError, apiGet } from "@/lib/api/client";
import { fmtDate, fmtMoney } from "@/lib/format";
import { fmtDays, fmtRange, HALF_LABEL, type LeaveRequest } from "@/features/leave/leave-utils";

export type ApprovalKind = "leave" | "expense" | "travel" | "perdiem" | "attendance" | "exit" | "asset";

interface EmployeeRef { id: string; legalName: string; employeeCode: string }

interface ExpenseClaim {
  id: string;
  employee: EmployeeRef;
  category: string;
  amount: number;
  expenseDate: string;
  merchant: string | null;
  businessPurpose: string | null;
  distanceKm: number | null;
  vehicleType: string | null;
  policyViolation: string | null;
  receiptFile: unknown | null;
  status: string;
  createdAt: string;
}

interface TravelRequest {
  id: string;
  employee: EmployeeRef;
  tripType: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  estimatedCost: number | null;
  purpose: string | null;
  status: string;
  createdAt: string;
}

interface PerDiemClaim {
  id: string;
  employee: EmployeeRef;
  policy: { id: string; category: string; dailyRate: number };
  travelRequestId: string | null;
  numberOfDays: number;
  computedAmount: number;
  status: string;
  createdAt: string;
}

/** One normalised shape the card UI renders, whatever the source type. */
export interface ApprovalItem {
  kind: ApprovalKind;
  id: string;
  requesterName: string;
  requesterCode: string;
  /** Headline, e.g. "Casual leave · 2 days". */
  title: string;
  /** Right-aligned emphasis, e.g. an amount. */
  highlight?: string;
  /** Secondary lines (dates, merchant, route…). */
  details: string[];
  /** Free-text purpose/reason, shown quoted. */
  note?: string | null;
  /** Policy warning worth surfacing to the approver. */
  alert?: string | null;
  tags: { label: string; tone: "green" | "amber" | "blue" | "gray" }[];
  submittedAt: string;
}

const spaced = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");

export const KIND_META: Record<ApprovalKind, { label: string; noun: string; base: string }> = {
  leave: { label: "Leave", noun: "leave request", base: "/leave/requests" },
  expense: { label: "Expense", noun: "expense claim", base: "/expense/claims" },
  travel: { label: "Travel", noun: "travel request", base: "/travel/requests" },
  perdiem: { label: "Per diem", noun: "per diem claim", base: "/expense/per-diem-claims" },
  attendance: { label: "Attendance", noun: "attendance correction", base: "/attendance/regularizations" },
  exit: { label: "Resignation", noun: "resignation", base: "/exit/resignation" },
  asset: { label: "Asset", noun: "asset request", base: "/assets/requests" },
};

interface RegularizationRow { id: string; employee: EmployeeRef | null; date: string; inTime: string | null; outTime: string | null; reason: string; status: string; createdAt: string }
interface ResignationRow { id: string; employee: EmployeeRef | null; reason: string; proposedLastDay: string; noticePeriodDays: number; status: string; createdAt: string }
interface AssetRequestRow { id: string; employee: EmployeeRef | null; kind: string; category: string; description: string; justification: string | null; status: string; createdAt: string }

/** The HR-only queue answers 403 for everyone else — that simply means "nothing for you here". */
const orEmptyIfForbidden = async (load: () => Promise<ApprovalItem[]>): Promise<ApprovalItem[]> => {
  try {
    return await load();
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return [];
    throw e;
  }
};

/**
 * Fetchers return only items awaiting MY decision. Only the leave endpoint filters by status server-side;
 * the expense/travel/per-diem "team" endpoints return every status for this approver, so filter here.
 */
export const FETCHERS: Record<ApprovalKind, () => Promise<ApprovalItem[]>> = {
  attendance: async () => [],
  exit: async () => [],
  asset: async () => [],
  leave: async () => {
    const rows = await apiGet<LeaveRequest[]>("/leave/requests/team?status=Pending");
    return rows
      .filter((r) => r.status === "Pending")
      .map<ApprovalItem>((r) => ({
        kind: "leave",
        id: r.id,
        requesterName: r.employee.legalName,
        requesterCode: r.employee.employeeCode,
        title: `${r.leaveType} leave · ${fmtDays(r.days)}`,
        details: [fmtRange(r.startDate, r.endDate), ...(r.halfDayPortion ? [HALF_LABEL[r.halfDayPortion]] : [])],
        note: r.reason,
        alert: r.lwpDays > 0 ? `${fmtDays(r.lwpDays)} exceed the available balance and will be unpaid (LWP).` : null,
        tags: [],
        submittedAt: r.createdAt,
      }));
  },
  expense: async () => {
    const rows = await apiGet<ExpenseClaim[]>("/expense/claims/team");
    return rows
      .filter((r) => r.status === "Pending")
      .map<ApprovalItem>((r) => ({
        kind: "expense",
        id: r.id,
        requesterName: r.employee.legalName,
        requesterCode: r.employee.employeeCode,
        title: spaced(r.category),
        highlight: fmtMoney(r.amount),
        details: [
          [r.merchant, fmtDate(r.expenseDate)].filter(Boolean).join(" · "),
          ...(r.distanceKm ? [`${r.distanceKm} km${r.vehicleType ? ` by ${r.vehicleType.toLowerCase()}` : ""}`] : []),
        ],
        note: r.businessPurpose,
        alert: r.policyViolation,
        tags: [r.receiptFile ? { label: "Receipt attached", tone: "green" } : { label: "No receipt", tone: "amber" }],
        submittedAt: r.createdAt,
      }));
  },
  travel: async () => {
    const rows = await apiGet<TravelRequest[]>("/travel/requests/team");
    return rows
      .filter((r) => r.status === "Pending")
      .map<ApprovalItem>((r) => ({
        kind: "travel",
        id: r.id,
        requesterName: r.employee.legalName,
        requesterCode: r.employee.employeeCode,
        title: `${r.origin} → ${r.destination}`,
        highlight: r.estimatedCost != null ? fmtMoney(r.estimatedCost) : undefined,
        details: [fmtRange(r.startDate, r.endDate)],
        note: r.purpose,
        tags: [{ label: spaced(r.tripType), tone: "blue" }],
        submittedAt: r.createdAt,
      }));
  },
  perdiem: async () => {
    const rows = await apiGet<PerDiemClaim[]>("/expense/per-diem-claims/team");
    return rows
      .filter((r) => r.status === "Pending")
      .map<ApprovalItem>((r) => ({
        kind: "perdiem",
        id: r.id,
        requesterName: r.employee.legalName,
        requesterCode: r.employee.employeeCode,
        title: `${spaced(r.policy.category)} per diem`,
        highlight: fmtMoney(r.computedAmount),
        details: [`${fmtDays(r.numberOfDays)} × ${fmtMoney(r.policy.dailyRate)}`],
        tags: r.travelRequestId ? [{ label: "Linked to a trip", tone: "blue" }] : [],
        submittedAt: r.createdAt,
      }));
  },
};

FETCHERS.attendance = async () => {
  const rows = await apiGet<RegularizationRow[]>("/attendance/regularizations/team?status=Pending");
  return rows.map<ApprovalItem>((r) => ({
    kind: "attendance",
    id: r.id,
    requesterName: r.employee?.legalName ?? "Employee",
    requesterCode: r.employee?.employeeCode ?? "",
    title: `Correction for ${fmtDate(r.date)}`,
    details: [`In ${r.inTime ?? "—"} · Out ${r.outTime ?? "—"}`],
    note: r.reason,
    tags: [],
    submittedAt: r.createdAt,
  }));
};

FETCHERS.exit = async () => {
  const rows = await apiGet<ResignationRow[]>("/exit/resignation/team?status=Pending");
  return rows.map<ApprovalItem>((r) => ({
    kind: "exit",
    id: r.id,
    requesterName: r.employee?.legalName ?? "Employee",
    requesterCode: r.employee?.employeeCode ?? "",
    title: "Resignation",
    details: [`Proposed last day ${fmtDate(r.proposedLastDay)}`, `Notice period ${r.noticePeriodDays} days`],
    note: r.reason,
    alert: (new Date(r.proposedLastDay).getTime() - new Date(r.createdAt).getTime()) / 86_400_000 < r.noticePeriodDays ? "Proposed last day is shorter than the notice period." : null,
    tags: [],
    submittedAt: r.createdAt,
  }));
};

FETCHERS.asset = () =>
  orEmptyIfForbidden(async () => {
    const rows = await apiGet<AssetRequestRow[]>("/assets/requests/queue?status=Pending");
    return rows.map<ApprovalItem>((r) => ({
      kind: "asset",
      id: r.id,
      requesterName: r.employee?.legalName ?? "Employee",
      requesterCode: r.employee?.employeeCode ?? "",
      title: r.kind === "Return" ? `Return · ${spaced(r.category)}` : `Request · ${spaced(r.category)}`,
      details: [r.description],
      note: r.justification,
      tags: [{ label: r.kind === "Return" ? "Return" : "New asset", tone: r.kind === "Return" ? "gray" : "blue" }],
      submittedAt: r.createdAt,
    }));
  });

export const decidePath = (kind: ApprovalKind, id: string, decision: "approve" | "reject") => `${KIND_META[kind].base}/${id}/${decision}`;
