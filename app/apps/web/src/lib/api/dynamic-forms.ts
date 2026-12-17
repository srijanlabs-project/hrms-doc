import { apiRequest } from "./http";

export type CustomFieldType = "Text" | "Number" | "Date" | "Boolean" | "Select";
export const CUSTOM_FIELD_TYPES: CustomFieldType[] = ["Text", "Number", "Date", "Boolean", "Select"];
/** Entity types custom fields / forms can attach to (mirrors the API's custom-field-entity-types.ts; the live list is fetched with listCustomFieldEntityTypes). */
export const FORM_ENTITY_TYPES = ["Employee", "Candidate", "Asset", "Visitor", "ExpenseClaim"] as const;
export type FormEntityType = (typeof FORM_ENTITY_TYPES)[number];

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  Employee: "Employee",
  Candidate: "Candidate",
  Asset: "Asset",
  Visitor: "Visitor",
  ExpenseClaim: "Expense claim",
};

export interface CustomFieldEntityTypes {
  supported: { entityType: string; label: string }[];
  unsupported: { entityType: string; reason: string }[];
}

export function listCustomFieldEntityTypes(): Promise<CustomFieldEntityTypes> {
  return apiRequest("/administration/custom-fields/entity-types");
}

export interface CustomFieldDefinition {
  id: string;
  entityType: string;
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  options: string[];
  isRequired: boolean;
  createdAt: string;
}

export interface CustomFieldInput {
  entityType: string;
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  options?: string[];
  isRequired?: boolean;
}

export interface FormDefinition {
  id: string;
  entityType: string;
  name: string;
  description: string | null;
  status: "Draft" | "Published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FormPlacement {
  id: string;
  formDefinitionId: string;
  customFieldDefinitionId: string;
  sortOrder: number;
  sectionLabel: string | null;
  isRequiredOverride: boolean | null;
  customFieldDefinition: CustomFieldDefinition;
}

export interface FormDefinitionDetail extends FormDefinition {
  placements: FormPlacement[];
}

export function listCustomFields(entityType: string): Promise<CustomFieldDefinition[]> {
  return apiRequest(`/administration/custom-fields/definitions?entityType=${encodeURIComponent(entityType)}`);
}

export function createCustomField(input: CustomFieldInput): Promise<CustomFieldDefinition> {
  return apiRequest("/administration/custom-fields/definitions", { method: "POST", body: JSON.stringify(input) });
}

export function listForms(entityType: string): Promise<FormDefinition[]> {
  return apiRequest(`/administration/form-definitions?entityType=${encodeURIComponent(entityType)}`);
}

export function getForm(id: string): Promise<FormDefinitionDetail> {
  return apiRequest(`/administration/form-definitions/${id}`);
}

export function createForm(input: { entityType: string; name: string; description?: string }): Promise<FormDefinition> {
  return apiRequest("/administration/form-definitions", { method: "POST", body: JSON.stringify(input) });
}

export function updateForm(id: string, input: { name?: string; description?: string }): Promise<FormDefinition> {
  return apiRequest(`/administration/form-definitions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteForm(id: string): Promise<void> {
  return apiRequest(`/administration/form-definitions/${id}`, { method: "DELETE" });
}

export function addFormField(
  formId: string,
  input: { customFieldDefinitionId: string; sortOrder: number; sectionLabel?: string; isRequiredOverride?: boolean },
): Promise<FormPlacement> {
  return apiRequest(`/administration/form-definitions/${formId}/placements`, { method: "POST", body: JSON.stringify(input) });
}

export function updateFormField(
  formId: string,
  placementId: string,
  input: { sectionLabel?: string; isRequiredOverride?: boolean | null },
): Promise<FormPlacement> {
  return apiRequest(`/administration/form-definitions/${formId}/placements/${placementId}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function removeFormField(formId: string, placementId: string): Promise<void> {
  return apiRequest(`/administration/form-definitions/${formId}/placements/${placementId}`, { method: "DELETE" });
}

export function reorderFormFields(formId: string, placementIds: string[]): Promise<FormDefinitionDetail> {
  return apiRequest(`/administration/form-definitions/${formId}/placements/order`, { method: "PUT", body: JSON.stringify({ placementIds }) });
}

export function publishForm(id: string): Promise<FormDefinition> {
  return apiRequest(`/administration/form-definitions/${id}/publish`, { method: "POST" });
}

export function unpublishForm(id: string): Promise<FormDefinition> {
  return apiRequest(`/administration/form-definitions/${id}/unpublish`, { method: "POST" });
}
