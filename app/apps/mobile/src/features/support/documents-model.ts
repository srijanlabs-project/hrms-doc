/** GET /documents/mine — published company documents, plus any HR has shared specifically with the caller. */
export interface DocVersion {
  id: string;
  versionNumber: number;
  fileId: string;
  notes: string | null;
  createdAt: string;
}

export interface CompanyDoc {
  id: string;
  employeeId: string | null;
  title: string;
  category: string;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  versions: DocVersion[];
}

/** One entry of GET /people/employees/:id/career → documents. */
export interface EmployeeDoc {
  id: string;
  documentType: string;
  title: string;
  referenceUrl: string | null;
  fileId: string | null;
  status: "Uploaded" | "Verified" | "Rejected" | "Expired" | string;
  reviewNote: string | null;
  createdAt: string;
  file: { id: string; originalName: string; mimeType: string } | null;
}

export interface Career {
  documents: EmployeeDoc[];
}

export interface Signature {
  id: string;
  typedFullName: string;
  signedAt: string;
}

/** What this device remembers about e-signatures (the career listing doesn't say whether a document is signed). */
export type SignedMap = Record<string, { name: string | null; at: string | null }>;

export const DOC_TYPES = [
  { value: "OfferLetter", label: "Offer letter" },
  { value: "Payslip", label: "Payslip" },
  { value: "Certificate", label: "Certificate" },
  { value: "IdProof", label: "ID proof" },
  { value: "Contract", label: "Contract" },
  { value: "Other", label: "Other" },
] as const;

export const docTypeLabel = (t: string) => DOC_TYPES.find((x) => x.value === t)?.label ?? t;

export const reviewLabel = (s: string) => (s === "Uploaded" ? "Awaiting review" : s);
export const reviewTone = (s: string): "amber" | "green" | "red" | "gray" => (s === "Verified" ? "green" : s === "Rejected" ? "red" : s === "Expired" ? "gray" : "amber");

export const latestVersion = (d: CompanyDoc): DocVersion | undefined => [...(d.versions ?? [])].sort((a, b) => b.versionNumber - a.versionNumber)[0];

/** Only http(s) links are ever opened from document records. */
export const safeLink = (url: string | null): string | null => {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};
