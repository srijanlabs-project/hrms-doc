import { apiRequest } from "./http";

export type BiometricVendor = "Hikvision" | "Generic";
export type BiometricDirection = "In" | "Out" | "Auto";
export type BiometricEventStatus = "Processed" | "Duplicate" | "UnknownEmployee" | "Error";

export interface BiometricDevice {
  id: string;
  name: string;
  vendor: BiometricVendor;
  connectionMode: string;
  serialNumber: string | null;
  geoFenceId: string | null;
  defaultDirection: BiometricDirection;
  isActive: boolean;
  lastEventAt: string | null;
  createdAt: string;
  /** Present on the list response only (not on create / update responses). */
  geoFence?: { name: string } | null;
}

export interface BiometricEvent {
  id: string;
  deviceId: string;
  employeeNo: string;
  eventTime: string;
  verifyMode: string | null;
  status: BiometricEventStatus;
  punchId: string | null;
  detail: string | null;
  raw: unknown;
  createdAt: string;
}

export interface CreateBiometricDeviceInput {
  name: string;
  vendor: BiometricVendor;
  serialNumber?: string;
  geoFenceId?: string;
  defaultDirection?: BiometricDirection;
}

export interface UpdateBiometricDeviceInput {
  name?: string;
  /** `null` unlinks the office. */
  geoFenceId?: string | null;
  defaultDirection?: BiometricDirection;
  isActive?: boolean;
}

/** The secret is returned exactly once — only its hash is stored server-side. `ingestUrl` is a path; prefix with the server origin. */
export interface DeviceSecretReveal {
  secret: string;
  ingestUrl: string;
}

export function listBiometricDevices(): Promise<BiometricDevice[]> {
  return apiRequest<BiometricDevice[]>("/attendance/biometric/devices");
}

export function createBiometricDevice(input: CreateBiometricDeviceInput): Promise<DeviceSecretReveal & { device: BiometricDevice }> {
  return apiRequest("/attendance/biometric/devices", { method: "POST", body: JSON.stringify(input) });
}

export function updateBiometricDevice(id: string, input: UpdateBiometricDeviceInput): Promise<BiometricDevice> {
  return apiRequest<BiometricDevice>(`/attendance/biometric/devices/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function rotateBiometricDeviceSecret(id: string): Promise<DeviceSecretReveal> {
  return apiRequest<DeviceSecretReveal>(`/attendance/biometric/devices/${id}/rotate-secret`, { method: "POST" });
}

/** Most recent 100 events (API cap), optionally filtered by device and/or status. */
export function listBiometricEvents(filters: { deviceId?: string; status?: string }): Promise<BiometricEvent[]> {
  const params = new URLSearchParams();
  if (filters.deviceId) params.set("deviceId", filters.deviceId);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString() ? `?${params.toString()}` : "";
  return apiRequest<BiometricEvent[]>(`/attendance/biometric/devices/events${query}`);
}
