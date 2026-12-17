import { apiRequest } from "./http";

export type ContractStatus = "Upcoming" | "Active" | "Expired" | "Superseded";

export interface ContractorContractRow {
  id: string;
  externalWorkerId: string;
  worker: { id: string; fullName: string; status: string; category: string; vendorName: string };
  startDate: string;
  endDate: string;
  renewalNumber: number;
  /** False once a later renewal replaced this contract — superseded rows are read-only history. */
  isCurrent: boolean;
  status: ContractStatus;
  /** Calendar days until the end date (negative once past); null for superseded rows. */
  daysToEnd: number | null;
  createdAt: string;
}

export function listContracts(externalWorkerId?: string): Promise<ContractorContractRow[]> {
  const query = externalWorkerId ? `?externalWorkerId=${encodeURIComponent(externalWorkerId)}` : "";
  return apiRequest<ContractorContractRow[]>(`/contractor/contracts${query}`);
}

/** Creates the worker's first contract, or a renewal if they already have one. */
export function createContract(input: { externalWorkerId: string; startDate: string; endDate: string }): Promise<unknown> {
  return apiRequest("/contractor/contracts", { method: "POST", body: JSON.stringify(input) });
}

export function updateContract(id: string, input: { startDate?: string; endDate?: string }): Promise<ContractorContractRow> {
  return apiRequest<ContractorContractRow>(`/contractor/contracts/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function terminateContract(id: string): Promise<ContractorContractRow> {
  return apiRequest<ContractorContractRow>(`/contractor/contracts/${id}/terminate`, { method: "POST" });
}
