import type { MutableRefObject } from "react";
import { apiPost } from "@/lib/api/client";
import { uploadFile } from "./upload";

/** GET /people/employees/:id/identity-finance — numbers arrive masked ("••••••234F"); the full value needs the reveal endpoint. */
export interface IdentityDoc {
  id: string;
  documentType: string;
  documentNumber: string;
  issuingCountry: string | null;
  expiryDate: string | null;
  status: "Active" | "Expired" | "Verified" | "Pending" | string;
  createdAt: string;
  updatedAt: string;
}

export interface BankAcct {
  id: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string | null;
  bankName: string;
  branchName: string | null;
  isPrimary: boolean;
  status: string;
  createdAt: string;
}

/** Deliberately narrow: the API also returns PAN/UAN/PF/ESIC numbers unmasked here, and we drop them before they reach memory. */
export interface TaxSummary {
  taxRegime: string | null;
  regimeElectedForFy: string | null;
}

export interface IdentityFinance {
  identityDocuments: IdentityDoc[];
  bankAccounts: BankAcct[];
  taxProfile: TaxSummary | null;
}

/** A change request filed from this device. The API has no "my requests" endpoint, so we track them locally (no numbers stored). */
export interface FiledRequest {
  id: string;
  kind: "identity" | "bank";
  label: string;
  /** identity document id (identity requests only). */
  targetId: string | null;
  /** Server timestamp of when HR received it. */
  at: string;
}

export const ID_TYPE_LABELS: Record<string, string> = {
  PAN: "PAN",
  Aadhaar: "Aadhaar",
  Passport: "Passport",
  DrivingLicense: "Driving licence",
  VoterID: "Voter ID",
  NationalID: "National ID",
  Visa: "Visa",
  Other: "Other ID",
};
export const idTypeLabel = (t: string) => ID_TYPE_LABELS[t] ?? t;

export const REQUESTS_MAX = 10;
export const REQUESTS_TTL_MS = 60 * 24 * 60 * 60 * 1000;

/** Display formatting for a revealed number: Aadhaar and account numbers in groups of four. */
export function formatRevealed(kind: "id" | "bank", type: string, value: string): string {
  const digits = value.replace(/\s+/g, "");
  if ((kind === "id" && type === "Aadhaar" && /^\d{12}$/.test(digits)) || (kind === "bank" && /^\d{8,20}$/.test(digits))) return digits.replace(/(.{4})/g, "$1 ").trim();
  return value;
}

export interface ProofCache {
  file: File;
  fileId?: string;
  recorded?: boolean;
}

/**
 * Uploads the proof and files it under "My documents" so HR can see it next to the change request
 * (the change-request endpoints themselves take no attachment). Each step is remembered, so a retry
 * after a later failure never uploads or files the same proof twice.
 */
export async function attachProof(employeeId: string, file: File, title: string, documentType: "IdProof" | "Other", cache: MutableRefObject<ProofCache | null>): Promise<void> {
  if (!cache.current || cache.current.file !== file) cache.current = { file };
  const c = cache.current;
  if (!c.fileId) c.fileId = (await uploadFile(file)).id;
  if (!c.recorded) {
    await apiPost(`/people/employees/${employeeId}/documents`, { documentType, title: title.slice(0, 160), fileId: c.fileId });
    c.recorded = true;
  }
}
