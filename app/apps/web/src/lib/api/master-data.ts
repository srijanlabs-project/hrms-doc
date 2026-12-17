import { apiRequest } from "./http";

export interface MasterDataSet {
  id: string;
  key: string;
  label: string;
  createdAt: string;
}

export interface MasterDataOption {
  id: string;
  masterDataSetId: string;
  value: string;
  label: string;
  sortOrder: number;
}

export interface MasterDataSetDetail extends MasterDataSet {
  options: MasterDataOption[];
}

const BASE = "/administration/master-data";

export function listMasterDataSets(): Promise<MasterDataSet[]> {
  return apiRequest(`${BASE}/sets`);
}

export function getMasterDataSet(key: string): Promise<MasterDataSetDetail> {
  return apiRequest(`${BASE}/sets/${encodeURIComponent(key)}`);
}

export function createMasterDataSet(input: { key: string; label: string }): Promise<MasterDataSet> {
  return apiRequest(`${BASE}/sets`, { method: "POST", body: JSON.stringify(input) });
}

export function updateMasterDataSet(id: string, input: { label: string }): Promise<MasterDataSet> {
  return apiRequest(`${BASE}/sets/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteMasterDataSet(id: string): Promise<void> {
  return apiRequest(`${BASE}/sets/${id}`, { method: "DELETE" });
}

export function addMasterDataOption(setId: string, input: { value: string; label: string; sortOrder?: number }): Promise<MasterDataOption> {
  return apiRequest(`${BASE}/sets/${setId}/options`, { method: "POST", body: JSON.stringify(input) });
}

export function updateMasterDataOption(setId: string, optionId: string, input: { label?: string; sortOrder?: number }): Promise<MasterDataOption> {
  return apiRequest(`${BASE}/sets/${setId}/options/${optionId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function removeMasterDataOption(setId: string, optionId: string): Promise<void> {
  return apiRequest(`${BASE}/sets/${setId}/options/${optionId}`, { method: "DELETE" });
}
