import { apiRequest } from "./http";

export interface Locale {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
}

export interface TranslationString {
  id: string;
  localeId: string;
  namespace: string;
  key: string;
  value: string;
  updatedAt: string;
}

const BASE = "/administration/localization";

export function listLocales(): Promise<Locale[]> {
  return apiRequest(`${BASE}/locales`);
}

export function createLocale(input: { code: string; name: string; isDefault?: boolean }): Promise<Locale> {
  return apiRequest(`${BASE}/locales`, { method: "POST", body: JSON.stringify(input) });
}

export function listTranslationStrings(localeId: string, namespace?: string): Promise<TranslationString[]> {
  const q = new URLSearchParams({ localeId });
  if (namespace) q.set("namespace", namespace);
  return apiRequest(`${BASE}/strings?${q.toString()}`);
}

export function upsertTranslationString(input: { localeId: string; namespace: string; key: string; value: string }): Promise<TranslationString> {
  return apiRequest(`${BASE}/strings`, { method: "POST", body: JSON.stringify(input) });
}
