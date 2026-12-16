export const CATEGORIES = [
  { value: "Travel", label: "Travel" },
  { value: "Lodging", label: "Lodging" },
  { value: "Meals", label: "Meals" },
  { value: "Transport", label: "Transport" },
  { value: "Mileage", label: "Mileage" },
  { value: "OfficeSupplies", label: "Office supplies" },
  { value: "Other", label: "Other" },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];
export const categoryLabel = (c: string) => CATEGORIES.find((x) => x.value === c)?.label ?? c;

/** GET /expense/claims/my (and the POST /expense/claims response, which adds `warning`). */
export interface Claim {
  id: string;
  category: string;
  amount: number;
  expenseDate: string;
  merchant: string | null;
  businessPurpose: string | null;
  status: "Pending" | "Approved" | "Rejected" | "Paid" | "Cancelled" | string;
  decisionNote: string | null;
  decidedAt: string | null;
  paidAt: string | null;
  distanceKm: number | null;
  vehicleType: string | null;
  gstAmount: number | null;
  gstNumber: string | null;
  policyViolation: string | null;
  receiptFile: { id: string; originalName: string; mimeType: string } | null;
  createdAt: string;
  warning?: string;
}

export interface StoredFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}
