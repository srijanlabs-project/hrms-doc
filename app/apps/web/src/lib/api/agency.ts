import { apiRequest } from "./http";

export interface AgencyVendor {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  isActive: boolean;
  category: "Vendor" | "Agency";
  commissionPercent: number | null;
}

export interface AgencyPlacement {
  id: string;
  vendorId: string;
  externalWorkerId: string;
  placementFee: number;
  /** ISO date (yyyy-mm-dd or full timestamp). */
  placementDate: string;
  status: "Active" | "Ended";
  createdAt: string;
  vendor: { id: string; name: string };
  externalWorker: { id: string; fullName: string };
}

export interface CreateAgencyInput {
  name: string;
  contactEmail?: string;
  contactPhone?: string;
  category: "Agency";
  commissionPercent?: number;
}

export interface CreatePlacementInput {
  vendorId: string;
  externalWorkerId: string;
  placementFee: number;
  placementDate: string;
}

export function listAgencies(): Promise<AgencyVendor[]> {
  return apiRequest<AgencyVendor[]>("/contractor/vendors/agencies");
}

export function createAgency(input: CreateAgencyInput): Promise<AgencyVendor> {
  return apiRequest<AgencyVendor>("/contractor/vendors", { method: "POST", body: JSON.stringify(input) });
}

export function listPlacements(vendorId?: string): Promise<AgencyPlacement[]> {
  const query = vendorId ? `?vendorId=${encodeURIComponent(vendorId)}` : "";
  return apiRequest<AgencyPlacement[]>(`/contractor/agency-placements${query}`);
}

export function createPlacement(input: CreatePlacementInput): Promise<AgencyPlacement> {
  return apiRequest<AgencyPlacement>("/contractor/agency-placements", { method: "POST", body: JSON.stringify(input) });
}

export function endPlacement(id: string): Promise<AgencyPlacement> {
  return apiRequest<AgencyPlacement>(`/contractor/agency-placements/${id}/end`, { method: "POST" });
}
