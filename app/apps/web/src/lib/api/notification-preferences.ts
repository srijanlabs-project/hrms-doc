import { apiRequest } from "./http";

export interface NotificationPreference {
  key: string;
  label: string;
  hint: string;
  /** Always delivered; cannot be switched off. */
  critical: boolean;
  enabled: boolean;
}

export function listNotificationPreferences(): Promise<NotificationPreference[]> {
  return apiRequest("/notifications/preferences");
}

export function setNotificationPreference(category: string, enabled: boolean): Promise<NotificationPreference[]> {
  return apiRequest("/notifications/preferences", { method: "PUT", body: JSON.stringify({ category, enabled }) });
}
