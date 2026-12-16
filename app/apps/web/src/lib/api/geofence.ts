import { apiRequest } from "./http";

export type GeofenceMode = "Enforce" | "Warn" | "Off";

export interface GeoFence {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isActive: boolean;
  createdAt: string;
  _count: { assignments: number };
}

export interface GeoFenceInput {
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface GeoFenceExemption {
  id: string;
  employeeId: string;
  reason: string | null;
  createdAt: string;
  employee: { employeeCode: string; legalName: string };
}

export type PunchFlag = "OUTSIDE_FENCE" | "MOCK_LOCATION" | "LOW_ACCURACY" | "NO_FENCE_CONFIGURED" | "EXEMPT";

export interface ReviewPunch {
  id: string;
  employeeId: string;
  punchedAt: string;
  direction: "In" | "Out";
  /** Mobile | Biometric | QR */
  source: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  geoFenceId: string | null;
  withinFence: boolean | null;
  distanceMeters: number | null;
  flags: string[];
  deviceRef: string | null;
  /** Face | Fingerprint | Card | Password (biometric only) */
  verifyMode: string | null;
  employee: { employeeCode: string; legalName: string };
  geoFence: { name: string } | null;
}

export interface PunchReviewFilters {
  from?: string;
  to?: string;
  employeeId?: string;
  flaggedOnly?: boolean;
}

export function listGeofences(): Promise<GeoFence[]> {
  return apiRequest<GeoFence[]>("/attendance/geofences");
}

export function createGeofence(input: GeoFenceInput): Promise<GeoFence> {
  return apiRequest<GeoFence>("/attendance/geofences", { method: "POST", body: JSON.stringify(input) });
}

export function updateGeofence(id: string, input: Partial<GeoFenceInput> & { isActive?: boolean }): Promise<GeoFence> {
  return apiRequest<GeoFence>(`/attendance/geofences/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function getGeofenceAssignments(id: string): Promise<{ geoFenceId: string; employeeIds: string[] }> {
  return apiRequest(`/attendance/geofences/${id}/assignments`);
}

/** Empty `employeeIds` = unrestricted (the employee may punch at any active fence). */
export function setGeofenceAssignments(id: string, employeeIds: string[]): Promise<{ geoFenceId: string; employeeIds: string[] }> {
  return apiRequest(`/attendance/geofences/${id}/assignments`, { method: "PUT", body: JSON.stringify({ employeeIds }) });
}

export function getGeofencePolicy(): Promise<{ mode: GeofenceMode }> {
  return apiRequest<{ mode: GeofenceMode }>("/attendance/geofences/policy");
}

export function setGeofencePolicy(mode: GeofenceMode): Promise<{ mode: GeofenceMode }> {
  return apiRequest<{ mode: GeofenceMode }>("/attendance/geofences/policy", { method: "PUT", body: JSON.stringify({ mode }) });
}

export function listGeofenceExemptions(): Promise<GeoFenceExemption[]> {
  return apiRequest<GeoFenceExemption[]>("/attendance/geofences/exemptions");
}

export function addGeofenceExemption(employeeId: string, reason?: string): Promise<GeoFenceExemption> {
  return apiRequest<GeoFenceExemption>("/attendance/geofences/exemptions", {
    method: "POST",
    body: JSON.stringify({ employeeId, reason: reason || undefined }),
  });
}

export function removeGeofenceExemption(employeeId: string): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>(`/attendance/geofences/exemptions/${employeeId}`, { method: "DELETE" });
}

/** HR review of punches. `from`/`to` are YYYY-MM-DD (inclusive); the API caps results at 200. */
export function listPunchesForReview(filters: PunchReviewFilters): Promise<ReviewPunch[]> {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.employeeId) params.set("employeeId", filters.employeeId);
  if (filters.flaggedOnly) params.set("flaggedOnly", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  return apiRequest<ReviewPunch[]>(`/attendance/punches${query}`);
}
