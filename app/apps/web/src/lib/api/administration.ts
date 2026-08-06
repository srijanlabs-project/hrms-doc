import { apiRequest } from "./http";
import type { TenantBranding, UpdateTenantBrandingInput } from "./types";

export function getTenantBranding(): Promise<TenantBranding | null> {
  return apiRequest<TenantBranding | null>("/administration/branding");
}

export function updateTenantBranding(input: UpdateTenantBrandingInput): Promise<TenantBranding> {
  return apiRequest<TenantBranding>("/administration/branding", { method: "PUT", body: JSON.stringify(input) });
}
