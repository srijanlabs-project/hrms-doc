import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../context/request-context.service";
import { AuditService } from "../audit/audit.service";
import { csvEscape } from "../csv/csv-escape";
import { CsvParseError, parseCsv } from "../csv/csv-parse";
import { AuthenticationAppError, NotFoundAppError, ValidationAppError } from "../errors/errors";
import { LocalizationRepository } from "./localization.repository";

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
const MAX_NAMESPACE_KEY = 120;
const MAX_VALUE = 4000;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// Values may span lines (\n, \r, \t) but not carry other control characters (e.g. NUL).
// eslint-disable-next-line no-control-regex
const VALUE_BAD_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type TranslationFormat = "csv" | "json";

export interface ImportProblem {
  line: number;
  message: string;
}

export interface TranslationImportResult {
  format: TranslationFormat;
  dryRun: boolean;
  totalRows: number;
  /** Valid rows (after de-duplicating repeated keys — last one wins). */
  valid: number;
  created: number;
  updated: number;
  skipped: number;
  duplicatesInFile: number;
  problems: ImportProblem[];
}

function substitute(value: string, params?: Record<string, string>): string {
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
}

/**
 * "Localization engine" catalog gap closure — see schema.prisma's Locale/
 * TranslationString doc comment for scope boundaries (backend
 * translation-lookup only, not a frontend i18n rewrite).
 *
 * translate() returns null whenever the tenant hasn't configured a locale
 * (or that specific string) at all — callers keep their existing hardcoded
 * English literal as a fallback (`translate(...) ?? "English text"`), so
 * behavior is byte-identical for every tenant until one explicitly creates a
 * second Locale and overrides a TranslationString.
 */
@Injectable()
export class LocalizationService {
  constructor(
    private readonly repository: LocalizationRepository,
    private readonly requestContext: RequestContextService,
    private readonly audit: AuditService,
  ) {}

  async translate(
    tenantId: string,
    namespace: string,
    key: string,
    localeId?: string,
    params?: Record<string, string>,
  ): Promise<string | null> {
    const locale = localeId
      ? await this.repository.findLocaleById(tenantId, localeId)
      : await this.repository.findDefaultLocale(tenantId);
    if (!locale) return null;

    let translation = await this.repository.findTranslation(tenantId, locale.id, namespace, key);
    if (!translation && !locale.isDefault) {
      const defaultLocale = await this.repository.findDefaultLocale(tenantId);
      if (defaultLocale) {
        translation = await this.repository.findTranslation(tenantId, defaultLocale.id, namespace, key);
      }
    }
    if (!translation) return null;

    return substitute(translation.value, params);
  }

  async createLocale(dto: { code: string; name: string; isDefault?: boolean }) {
    const tenantId = this.requireTenantId();
    return this.repository.createLocale(tenantId, dto);
  }

  /**
   * Locales with `stringCount` (translated, non-empty strings) and `missingCount`: how many of the default
   * locale's translated keys have no translation (absent or empty) in that locale. `missingCount` is null for
   * the default locale itself and when no default locale is set (nothing to compare against).
   */
  async listLocales() {
    const tenantId = this.requireTenantId();
    const [locales, translated] = await Promise.all([this.repository.findAllLocales(tenantId), this.repository.findTranslatedKeys(tenantId)]);
    const defaultLocale = locales.find((l) => l.isDefault);
    const keysByLocale = new Map<string, Set<string>>();
    for (const t of translated) {
      const set = keysByLocale.get(t.localeId) ?? new Set<string>();
      set.add(`${t.namespace}\u0000${t.key}`);
      keysByLocale.set(t.localeId, set);
    }
    const defaultKeys = defaultLocale ? (keysByLocale.get(defaultLocale.id) ?? new Set<string>()) : null;
    return locales.map((l) => {
      const own = keysByLocale.get(l.id) ?? new Set<string>();
      let missingCount: number | null = null;
      if (defaultKeys && l.id !== defaultLocale!.id) {
        missingCount = 0;
        for (const k of defaultKeys) if (!own.has(k)) missingCount++;
      }
      return { ...l, stringCount: own.size, missingCount };
    });
  }

  async deleteTranslation(id: string) {
    const tenantId = this.requireTenantId();
    const existing = await this.repository.findTranslationById(tenantId, id);
    if (!existing) throw new NotFoundAppError("OBJ-TRANSLATION-STRING", "Translation string not found.");
    await this.repository.deleteTranslation(tenantId, id);
    await this.audit.record({
      entityType: "TranslationString",
      entityId: id,
      action: "Deleted",
      before: { localeId: existing.localeId, namespace: existing.namespace, key: existing.key },
    });
    return { deleted: true };
  }

  /** Server-side export of one locale's strings: CSV (namespace,key,value; formula-safe via csvEscape) or JSON. */
  async exportTranslations(localeId: string, format: TranslationFormat) {
    const tenantId = this.requireTenantId();
    const locale = await this.repository.findLocaleById(tenantId, localeId);
    if (!locale) throw new NotFoundAppError("OBJ-LOCALE", "Locale not found.");
    const strings = await this.repository.findTranslationsForLocale(tenantId, localeId);
    const rows = [...strings].sort((a, b) => a.namespace.localeCompare(b.namespace) || a.key.localeCompare(b.key));
    if (format === "json") {
      const body = JSON.stringify(
        { locale: locale.code, strings: rows.map((r) => ({ namespace: r.namespace, key: r.key, value: r.value })) },
        null,
        2,
      );
      return { filename: `translations-${locale.code}.json`, contentType: "application/json; charset=utf-8", body };
    }
    const lines = [["namespace", "key", "value"], ...rows.map((r) => [r.namespace, r.key, r.value])].map((cells) => cells.map(csvEscape).join(","));
    // BOM so Excel opens non-Latin scripts (Hindi, Arabic...) correctly.
    return { filename: `translations-${locale.code}.csv`, contentType: "text/csv; charset=utf-8", body: `\uFEFF${lines.join("\r\n")}\r\n` };
  }

  /**
   * Server-side import. Accepts CSV (header optional: namespace,key,value) or JSON (`[{namespace,key,value}]` or
   * `{strings:[...]}`). Every row is validated; invalid rows are skipped and reported, valid ones are applied in
   * one transaction (or only counted when `dryRun`). Existing keys are overwritten. The "'" that CSV export
   * prepends to formula-looking text is removed so export -> import round-trips.
   */
  async importTranslations(
    localeId: string,
    file: { originalname?: string; mimetype?: string; buffer: Buffer; size?: number },
    opts: { dryRun?: boolean; format?: TranslationFormat } = {},
  ): Promise<TranslationImportResult> {
    const tenantId = this.requireTenantId();
    const locale = await this.repository.findLocaleById(tenantId, localeId);
    if (!locale) throw new NotFoundAppError("OBJ-LOCALE", "Locale not found.");
    if (file.buffer.length > MAX_IMPORT_BYTES) {
      throw new ValidationAppError([{ field: "file", code: "TOO_LARGE", message: `File is larger than ${MAX_IMPORT_BYTES / 1024 / 1024} MB.` }]);
    }
    const format = opts.format ?? this.detectFormat(file);
    const text = file.buffer.toString("utf8");
    const raw = format === "json" ? this.rowsFromJson(text) : this.rowsFromCsv(text);

    const problems: ImportProblem[] = [];
    const byKey = new Map<string, { namespace: string; key: string; value: string }>();
    let duplicatesInFile = 0;
    for (const r of raw) {
      const problem = this.validateRow(r.namespace, r.key, r.value);
      if (problem) {
        problems.push({ line: r.line, message: problem });
        continue;
      }
      const id = `${r.namespace}\u0000${r.key}`;
      if (byKey.has(id)) duplicatesInFile++;
      byKey.set(id, { namespace: r.namespace, key: r.key, value: r.value });
    }
    const valid = [...byKey.values()];
    const dryRun = opts.dryRun ?? false;

    let created = 0;
    let updated = 0;
    if (!dryRun && valid.length > 0) {
      ({ created, updated } = await this.repository.bulkUpsertTranslations(tenantId, localeId, valid));
      await this.audit.record({
        entityType: "Locale",
        entityId: localeId,
        action: "TranslationsImported",
        after: { locale: locale.code, format, created, updated, skipped: problems.length },
      });
    }
    return { format, dryRun, totalRows: raw.length, valid: valid.length, created, updated, skipped: problems.length, duplicatesInFile, problems: problems.slice(0, 50) };
  }

  private detectFormat(file: { originalname?: string; mimetype?: string }): TranslationFormat {
    const name = (file.originalname ?? "").toLowerCase();
    if (name.endsWith(".json") || file.mimetype === "application/json") return "json";
    if (name.endsWith(".csv") || file.mimetype === "text/csv" || file.mimetype === "application/vnd.ms-excel") return "csv";
    throw new ValidationAppError([{ field: "file", code: "UNSUPPORTED_FORMAT", message: "Upload a .csv or .json file." }]);
  }

  private rowsFromCsv(text: string): { line: number; namespace: string; key: string; value: string }[] {
    let table: string[][];
    try {
      table = parseCsv(text, { maxRows: MAX_IMPORT_ROWS + 1 });
    } catch (err) {
      if (err instanceof CsvParseError) throw new ValidationAppError([{ field: "file", code: "INVALID_CSV", message: err.message }]);
      throw err;
    }
    const hasHeader = table[0]?.[0]?.trim().toLowerCase() === "namespace";
    const body = hasHeader ? table.slice(1) : table;
    if (body.length > MAX_IMPORT_ROWS) {
      throw new ValidationAppError([{ field: "file", code: "TOO_MANY_ROWS", message: `A file may hold at most ${MAX_IMPORT_ROWS} strings.` }]);
    }
    return body.map((cells, i) => ({
      line: i + 1 + (hasHeader ? 1 : 0),
      namespace: (cells[0] ?? "").trim(),
      key: (cells[1] ?? "").trim(),
      // Undo csvEscape's formula guard ("'" before = + - @ TAB CR) so export -> import round-trips.
      value: (cells[2] ?? "").replace(/^'(?=[=+\-@\t\r])/, ""),
    }));
  }

  private rowsFromJson(text: string): { line: number; namespace: string; key: string; value: string }[] {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ValidationAppError([{ field: "file", code: "INVALID_JSON", message: "The file is not valid JSON." }]);
    }
    const list = Array.isArray(parsed) ? parsed : (parsed as { strings?: unknown })?.strings;
    if (!Array.isArray(list)) {
      throw new ValidationAppError([{ field: "file", code: "INVALID_JSON", message: "Expected an array of {namespace,key,value} or an object with a \"strings\" array." }]);
    }
    if (list.length > MAX_IMPORT_ROWS) {
      throw new ValidationAppError([{ field: "file", code: "TOO_MANY_ROWS", message: `A file may hold at most ${MAX_IMPORT_ROWS} strings.` }]);
    }
    return list.map((item, i) => {
      const o = (item ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : String(v));
      return { line: i + 1, namespace: str(o.namespace).trim(), key: str(o.key).trim(), value: str(o.value) };
    });
  }

  private validateRow(namespace: string, key: string, value: string): string | null {
    if (!namespace || !key) return "namespace and key are required.";
    if (namespace.length > MAX_NAMESPACE_KEY || key.length > MAX_NAMESPACE_KEY) return `namespace/key longer than ${MAX_NAMESPACE_KEY} characters.`;
    if (CONTROL_CHARS.test(namespace) || CONTROL_CHARS.test(key)) return "namespace/key contain control characters.";
    if (value.length > MAX_VALUE) return `text longer than ${MAX_VALUE} characters.`;
    if (VALUE_BAD_CONTROL_CHARS.test(value)) return "text contains control characters.";
    return null;
  }

  async listTranslations(localeId: string, namespace?: string) {
    const tenantId = this.requireTenantId();
    return this.repository.findTranslationsForLocale(tenantId, localeId, namespace);
  }

  async upsertTranslation(dto: { localeId: string; namespace: string; key: string; value: string }) {
    const tenantId = this.requireTenantId();
    return this.repository.upsertTranslation(tenantId, dto.localeId, dto.namespace, dto.key, dto.value);
  }

  private requireTenantId(): string {
    const tenantId = this.requestContext.tenantId;
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return tenantId;
  }
}
