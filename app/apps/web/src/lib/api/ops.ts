import { apiRequest } from "./http";
import type { CreateDisasterRecoveryPlanInput, CreateReleaseRecordInput, DisasterRecoveryPlan, ReleaseRecord } from "./types";

export interface BackupRecord {
  id: string;
  status: "Succeeded" | "Failed";
  triggeredBy: "Manual" | "Scheduled";
  tableCounts: Record<string, number>;
  errorMessage: string | null;
  createdAt: string;
  file: { id: string; originalName: string; sizeBytes: number } | null;
}

export interface BackupPreview {
  valid: boolean;
  reason?: string;
  recomputedCounts?: Record<string, number>;
  matchesRecordedCounts?: boolean;
  snapshotCreatedAt?: string;
}

export function runBackupNow(): Promise<BackupRecord> {
  return apiRequest("/ops/backups", { method: "POST" });
}

export function listBackupRecords(): Promise<BackupRecord[]> {
  return apiRequest("/ops/backups");
}

export function previewBackupRestore(id: string): Promise<BackupPreview> {
  return apiRequest(`/ops/backups/${id}/preview`);
}

export interface SystemHealth {
  service: string;
  status: "up" | "down";
  database: "up" | "down";
  time: string;
}

/** Bypasses apiRequest deliberately: a 503 "down" response is a valid, informative result here, not an ApiError to throw. */
export async function getSystemHealth(): Promise<SystemHealth> {
  try {
    const res = await fetch("/api/v1/health");
    const body = (await res.json()) as { data: SystemHealth };
    return body.data;
  } catch {
    // Proxy 502 (HTML) or a dropped connection: report the API as down rather than crashing the panel.
    return { service: "api", status: "down", database: "down", time: new Date().toISOString() };
  }
}

export function createReleaseRecord(input: CreateReleaseRecordInput): Promise<ReleaseRecord> {
  return apiRequest<ReleaseRecord>("/ops/releases", { method: "POST", body: JSON.stringify(input) });
}

export function listReleaseRecords(): Promise<ReleaseRecord[]> {
  return apiRequest<ReleaseRecord[]>("/ops/releases");
}

export function rollbackReleaseRecord(id: string): Promise<ReleaseRecord> {
  return apiRequest<ReleaseRecord>(`/ops/releases/${id}/rollback`, { method: "POST" });
}

/** "Disaster-recovery readiness" catalog gap closure. */
export function createDisasterRecoveryPlan(input: CreateDisasterRecoveryPlanInput): Promise<DisasterRecoveryPlan> {
  return apiRequest<DisasterRecoveryPlan>("/ops/disaster-recovery-plans", { method: "POST", body: JSON.stringify(input) });
}

export function listDisasterRecoveryPlans(): Promise<DisasterRecoveryPlan[]> {
  return apiRequest<DisasterRecoveryPlan[]>("/ops/disaster-recovery-plans");
}

export function activateDisasterRecoveryPlan(id: string): Promise<DisasterRecoveryPlan> {
  return apiRequest<DisasterRecoveryPlan>(`/ops/disaster-recovery-plans/${id}/activate`, { method: "POST" });
}

export function recordDisasterRecoveryTest(id: string): Promise<DisasterRecoveryPlan> {
  return apiRequest<DisasterRecoveryPlan>(`/ops/disaster-recovery-plans/${id}/record-test`, { method: "POST" });
}
