import { apiRequest } from "./http";

export interface PermissionDefinition {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  createdAt: string;
}

export interface RoleDefinition {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  createdAt: string;
  permissionLinks: { permission: PermissionDefinition }[];
}

export interface PermissionInput {
  code: string;
  name: string;
  category: string;
  description?: string;
}

export interface RoleInput {
  code: string;
  name: string;
  description?: string;
  /** Only used when seeding the built-in login roles. */
  isSystemRole?: boolean;
}

export interface SuggestedPermission {
  code: string;
  name: string;
  category: string;
  description: string;
  /** What the API enforces with this code, in plain words. */
  enforces: string;
  /** Linking it to a custom role makes that role admin tier (only an org admin can assign it). */
  adminTier?: boolean;
}

const BASE = "/security/role-catalog";

/** The documented list of permission codes the API enforces with @RequiresPermission. */
export function listPermissionSuggestions(): Promise<SuggestedPermission[]> {
  return apiRequest(`${BASE}/permission-suggestions`);
}

export function listPermissionDefinitions(): Promise<PermissionDefinition[]> {
  return apiRequest(`${BASE}/permissions`);
}

export function createPermissionDefinition(input: PermissionInput): Promise<PermissionDefinition> {
  return apiRequest(`${BASE}/permissions`, { method: "POST", body: JSON.stringify(input) });
}

/** `code` is immutable — it is the key enforced routes look the permission up by. */
export function updatePermissionDefinition(
  id: string,
  input: Partial<Pick<PermissionInput, "name" | "category" | "description">>,
): Promise<PermissionDefinition> {
  return apiRequest(`${BASE}/permissions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deletePermissionDefinition(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`${BASE}/permissions/${id}`, { method: "DELETE" });
}

export function listRoleDefinitions(): Promise<RoleDefinition[]> {
  return apiRequest(`${BASE}/roles`);
}

export function createRoleDefinition(input: RoleInput): Promise<RoleDefinition> {
  return apiRequest(`${BASE}/roles`, { method: "POST", body: JSON.stringify(input) });
}

export function updateRoleDefinition(id: string, input: Partial<Pick<RoleInput, "name" | "description">>): Promise<RoleDefinition> {
  return apiRequest(`${BASE}/roles/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteRoleDefinition(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`${BASE}/roles/${id}`, { method: "DELETE" });
}

export function linkRolePermission(roleId: string, permissionId: string): Promise<unknown> {
  return apiRequest(`${BASE}/roles/${roleId}/permissions/${permissionId}`, { method: "POST" });
}

export function unlinkRolePermission(roleId: string, permissionId: string): Promise<unknown> {
  return apiRequest(`${BASE}/roles/${roleId}/permissions/${permissionId}`, { method: "DELETE" });
}
