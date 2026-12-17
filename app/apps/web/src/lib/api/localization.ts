import { apiRequest, parseApiResponse, safeFetch } from "./http";

export interface Locale {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  /** Translated (non-empty) strings in this locale. */
  stringCount: number;
  /** Default-locale strings with no translation here; null for the default locale itself or when no default is set. */
  missingCount: number | null;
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

export function deleteTranslationString(id: string): Promise<{ deleted: boolean }> {
  return apiRequest(`${BASE}/strings/${id}`, { method: "DELETE" });
}

export type TranslationFormat = "csv" | "json";

/** Same-origin download URL for the server-side export (the session cookie rides along). */
export function translationExportUrl(localeId: string, format: TranslationFormat): string {
  return `/api/v1${BASE}/strings/export?localeId=${encodeURIComponent(localeId)}&format=${format}`;
}

export interface TranslationImportResult {
  format: TranslationFormat;
  dryRun: boolean;
  totalRows: number;
  valid: number;
  created: number;
  updated: number;
  skipped: number;
  duplicatesInFile: number;
  problems: { line: number; message: string }[];
}

/** Server-side import of a .csv or .json file. `dryRun` validates and counts without writing. */
export async function importTranslationStrings(localeId: string, file: File, dryRun: boolean): Promise<TranslationImportResult> {
  const formData = new FormData();
  formData.append("file", file);
  const path = `${BASE}/strings/import?localeId=${encodeURIComponent(localeId)}${dryRun ? "&dryRun=true" : ""}`;
  const res = await safeFetch(`/api/v1${path}`, { method: "POST", credentials: "include", body: formData });
  return parseApiResponse<TranslationImportResult>(res, path);
}
