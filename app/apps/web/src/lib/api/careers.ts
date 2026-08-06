import { apiRequest } from "./http";
import type { CareerApplicationStatus, CareerApplyInput, CareerOpening } from "./types";

/**
 * "Candidate/career portal + job board integration" catalog gap closure —
 * the only unauthenticated surface in Recruitment. Every call resolves
 * tenant from an explicit tenantCode, same pattern as auth's OTP request.
 */
export function listOpenPositions(tenantCode: string): Promise<CareerOpening[]> {
  return apiRequest<CareerOpening[]>(`/careers/${encodeURIComponent(tenantCode)}/openings`);
}

export function applyToPosition(input: CareerApplyInput) {
  return apiRequest("/careers/apply", { method: "POST", body: JSON.stringify(input) });
}

export function getApplicationStatus(tenantCode: string, email: string, requisitionId: string): Promise<CareerApplicationStatus> {
  const query = new URLSearchParams({ tenantCode, email, requisitionId }).toString();
  return apiRequest<CareerApplicationStatus>(`/careers/status?${query}`);
}
