import { apiRequest } from "./http";
import { uploadExcelFile } from "./excelUpload";
import type { BulkImportRowResult, CreateEmployeeInput, Employee } from "./types";

export function listEmployees(): Promise<Employee[]> {
  return apiRequest<Employee[]>("/people/employees");
}

export function getEmployee(id: string): Promise<Employee> {
  return apiRequest<Employee>(`/people/employees/${id}`);
}

export function createEmployee(input: CreateEmployeeInput): Promise<Employee> {
  return apiRequest<Employee>("/people/employees", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function bulkImportEmployees(rows: Record<string, unknown>[]): Promise<BulkImportRowResult[]> {
  return apiRequest<BulkImportRowResult[]>("/people/employees/bulk", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });
}

/** "All upload" gap closure — uploads a filled-in .xlsx template instead of pasting CSV. */
export function bulkImportEmployeesUpload(file: File, dryRun: boolean): Promise<BulkImportRowResult[]> {
  return uploadExcelFile(`/people/employees/bulk/upload?dryRun=${dryRun}`, file);
}

export function employeeBulkImportTemplateUrl(): string {
  return "/api/v1/people/employees/bulk/template";
}

export function separateEmployee(id: string, lastWorkingDay: string, reason?: string): Promise<Employee> {
  return apiRequest<Employee>(`/people/employees/${id}/separate`, {
    method: "POST",
    body: JSON.stringify({ lastWorkingDay, reason }),
  });
}
