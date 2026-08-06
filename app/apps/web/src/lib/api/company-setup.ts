import { apiRequest } from "./http";
import { uploadExcelFile } from "./excelUpload";

export interface RowResult {
  entity: string;
  code: string;
  success: boolean;
  error?: string;
}

export interface StepResult {
  dryRun: boolean;
  total: number;
  succeeded: number;
  failed: number;
  results: RowResult[];
}

export interface SetupStatus {
  departments: number;
  designations: number;
  grades: number;
  employees: number;
  withManager: number;
  withSalary: number;
}

export type SetupStepKey = "structure" | "employees" | "managers" | "salary";

export function getSetupStatus(): Promise<SetupStatus> {
  return apiRequest("/implementation/company-setup/status");
}

export function runSetupStep(step: SetupStepKey, payload: unknown, dryRun: boolean): Promise<StepResult> {
  return apiRequest(`/implementation/company-setup/${step}`, {
    method: "POST",
    body: JSON.stringify({ ...(payload as object), dryRun }),
  });
}

/** "All upload" gap closure — uploads a filled-in .xlsx template instead of pasting JSON. */
export function runSetupStepUpload(step: SetupStepKey, file: File, dryRun: boolean): Promise<StepResult> {
  return uploadExcelFile(`/implementation/company-setup/${step}/upload?dryRun=${dryRun}`, file);
}

export function setupStepTemplateUrl(step: SetupStepKey): string {
  return `/api/v1/implementation/company-setup/${step}/template`;
}
