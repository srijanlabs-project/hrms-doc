import type { Locale, TranslationString } from "@prisma/client";
import type { AuditService } from "../audit/audit.service";
import type { RequestContextService } from "../context/request-context.service";
import { LocalizationService } from "./localization.service";
import type { LocalizationRepository } from "./localization.repository";

function makeLocale(overrides: Partial<Locale> = {}): Locale {
  return { id: "locale-en", tenantId: "tenant-1", code: "en", name: "English", isDefault: true, createdAt: new Date(), ...overrides };
}

function makeTranslation(overrides: Partial<TranslationString> = {}): TranslationString {
  return {
    id: "t-1",
    tenantId: "tenant-1",
    localeId: "locale-en",
    namespace: "leave.notification",
    key: "request-submitted-title",
    value: "New leave request",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeService(overrides: Partial<Record<keyof LocalizationRepository, jest.Mock>> = {}) {
  const repository = {
    findLocaleById: jest.fn().mockResolvedValue(null),
    findDefaultLocale: jest.fn().mockResolvedValue(null),
    findTranslation: jest.fn().mockResolvedValue(null),
    findAllLocales: jest.fn(),
    findTranslationsForLocale: jest.fn(),
    createLocale: jest.fn(),
    upsertTranslation: jest.fn(),
    findTranslatedKeys: jest.fn().mockResolvedValue([]),
    findTranslationById: jest.fn().mockResolvedValue(null),
    deleteTranslation: jest.fn(),
    bulkUpsertTranslations: jest.fn().mockResolvedValue({ created: 0, updated: 0 }),
    ...overrides,
  } as unknown as LocalizationRepository;
  const requestContext = { tenantId: "tenant-1", correlationId: "corr-1" } as unknown as RequestContextService;
  const audit = { record: jest.fn() } as unknown as AuditService;
  return { service: new LocalizationService(repository, requestContext, audit), repository, audit };
}

describe("LocalizationService.translate", () => {
  it("returns null when the tenant has no default locale configured at all — callers fall back to their hardcoded English literal", async () => {
    const { service } = makeService();

    const result = await service.translate("tenant-1", "leave.notification", "request-submitted-title");

    expect(result).toBeNull();
  });

  it("returns null when a locale exists but no TranslationString has been set for that key", async () => {
    const { service } = makeService({ findDefaultLocale: jest.fn().mockResolvedValue(makeLocale()) });

    const result = await service.translate("tenant-1", "leave.notification", "request-submitted-title");

    expect(result).toBeNull();
  });

  it("returns the translated value for the tenant's default locale when configured", async () => {
    const { service } = makeService({
      findDefaultLocale: jest.fn().mockResolvedValue(makeLocale()),
      findTranslation: jest.fn().mockResolvedValue(makeTranslation({ value: "Nouvelle demande de congé" })),
    });

    const result = await service.translate("tenant-1", "leave.notification", "request-submitted-title");

    expect(result).toBe("Nouvelle demande de congé");
  });

  it("falls back to the default locale's string when a non-default locale has no override for that key", async () => {
    const frLocale = makeLocale({ id: "locale-fr", code: "fr", isDefault: false });
    const enLocale = makeLocale();
    const { service, repository } = makeService({
      findLocaleById: jest.fn().mockResolvedValue(frLocale),
      findDefaultLocale: jest.fn().mockResolvedValue(enLocale),
      findTranslation: jest
        .fn()
        .mockResolvedValueOnce(null) // no fr override
        .mockResolvedValueOnce(makeTranslation()), // default locale has it
    });

    const result = await service.translate("tenant-1", "leave.notification", "request-submitted-title", "locale-fr");

    expect(result).toBe("New leave request");
    expect(repository.findTranslation).toHaveBeenNthCalledWith(1, "tenant-1", "locale-fr", "leave.notification", "request-submitted-title");
    expect(repository.findTranslation).toHaveBeenNthCalledWith(2, "tenant-1", "locale-en", "leave.notification", "request-submitted-title");
  });

  it("does not fall back a second time when the requested locale IS the default locale", async () => {
    const { service, repository } = makeService({ findDefaultLocale: jest.fn().mockResolvedValue(makeLocale()) });

    await service.translate("tenant-1", "leave.notification", "request-submitted-title");

    expect(repository.findDefaultLocale).toHaveBeenCalledTimes(1);
  });

  it("substitutes {param} placeholders and leaves unknown placeholders untouched", async () => {
    const { service } = makeService({
      findDefaultLocale: jest.fn().mockResolvedValue(makeLocale()),
      findTranslation: jest.fn().mockResolvedValue(makeTranslation({ value: "Hello {name}, you have {count} pending {unknown}" })),
    });

    const result = await service.translate("tenant-1", "ns", "key", undefined, { name: "Alex", count: "3" });

    expect(result).toBe("Hello Alex, you have 3 pending {unknown}");
  });
});

describe("LocalizationService admin API (missing counts, delete, import/export)", () => {
  const en = makeLocale();
  const hi = makeLocale({ id: "locale-hi", code: "hi", name: "Hindi", isDefault: false });
  const key = (localeId: string, namespace: string, k: string) => ({ localeId, namespace, key: k });

  it("reports per-locale string and missing counts against the default locale", async () => {
    const { service } = makeService({
      findAllLocales: jest.fn().mockResolvedValue([en, hi]),
      findTranslatedKeys: jest.fn().mockResolvedValue([key("locale-en", "a", "1"), key("locale-en", "a", "2"), key("locale-en", "a", "3"), key("locale-hi", "a", "1")]),
    });
    const locales = await service.listLocales();
    expect(locales.find((l) => l.code === "en")).toMatchObject({ stringCount: 3, missingCount: null });
    expect(locales.find((l) => l.code === "hi")).toMatchObject({ stringCount: 1, missingCount: 2 });
  });

  it("returns null missing counts when no default locale exists", async () => {
    const { service } = makeService({ findAllLocales: jest.fn().mockResolvedValue([hi]) });
    expect((await service.listLocales())[0]).toMatchObject({ missingCount: null });
  });

  it("deletes a string (404 when absent) and audits it", async () => {
    const { service, repository, audit } = makeService({ findTranslationById: jest.fn().mockResolvedValue(makeTranslation()) });
    await expect(service.deleteTranslation("t-1")).resolves.toEqual({ deleted: true });
    expect(repository.deleteTranslation).toHaveBeenCalledWith("tenant-1", "t-1");
    expect(audit.record).toHaveBeenCalled();
    const missing = makeService();
    await expect(missing.service.deleteTranslation("nope")).rejects.toThrow(/not found/i);
  });

  it("exports CSV with formula-safe cells and a header; JSON export carries the locale code", async () => {
    const strings = [makeTranslation({ key: "b", value: "=HYPERLINK(\"x\")" }), makeTranslation({ key: "a", value: "plain, with comma" })];
    const { service } = makeService({
      findLocaleById: jest.fn().mockResolvedValue(en),
      findTranslationsForLocale: jest.fn().mockResolvedValue(strings),
    });
    const csv = await service.exportTranslations("locale-en", "csv");
    expect(csv.filename).toBe("translations-en.csv");
    expect(csv.body).toContain("namespace,key,value");
    expect(csv.body).toContain(`leave.notification,b,"'=HYPERLINK(""x"")"`);
    expect(csv.body).toContain('leave.notification,a,"plain, with comma"');
    const json = JSON.parse((await service.exportTranslations("locale-en", "json")).body);
    expect(json.locale).toBe("en");
    expect(json.strings).toHaveLength(2);
  });

  it("imports CSV: validates rows, strips the export formula guard, de-duplicates, skips bad rows and writes valid ones", async () => {
    const { service, repository } = makeService({
      findLocaleById: jest.fn().mockResolvedValue(hi),
      bulkUpsertTranslations: jest.fn().mockResolvedValue({ created: 2, updated: 0 }),
    });
    const csv = ["namespace,key,value", "n,k1,hello", "n,k2,'=SUM(1)", ",nokey,x", "n,k1,hello again", `n,${"k".repeat(121)},x`].join("\r\n");
    const result = await service.importTranslations("locale-hi", { originalname: "t.csv", buffer: Buffer.from(csv) });
    expect(result).toMatchObject({ format: "csv", totalRows: 5, valid: 2, skipped: 2, duplicatesInFile: 1, created: 2, dryRun: false });
    expect(result.problems.map((p) => p.line)).toEqual([4, 6]);
    expect(repository.bulkUpsertTranslations).toHaveBeenCalledWith("tenant-1", "locale-hi", [
      { namespace: "n", key: "k1", value: "hello again" },
      { namespace: "n", key: "k2", value: "=SUM(1)" },
    ]);
  });

  it("does not write on dryRun, and imports JSON in both accepted shapes", async () => {
    const { service, repository } = makeService({ findLocaleById: jest.fn().mockResolvedValue(hi) });
    const json = JSON.stringify({ strings: [{ namespace: "n", key: "k", value: "v" }] });
    const dry = await service.importTranslations("locale-hi", { originalname: "t.json", buffer: Buffer.from(json) }, { dryRun: true });
    expect(dry).toMatchObject({ format: "json", valid: 1, dryRun: true });
    expect(repository.bulkUpsertTranslations).not.toHaveBeenCalled();
    const arr = await service.importTranslations("locale-hi", { originalname: "t.json", buffer: Buffer.from(JSON.stringify([{ namespace: "n", key: "k", value: "v" }])) });
    expect(arr.valid).toBe(1);
    expect(repository.bulkUpsertTranslations).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized, malformed and unsupported uploads, and unknown locales", async () => {
    const { service } = makeService({ findLocaleById: jest.fn().mockResolvedValue(hi) });
    await expect(service.importTranslations("locale-hi", { originalname: "t.csv", buffer: Buffer.alloc(2 * 1024 * 1024 + 1) })).rejects.toThrow(/invalid/i);
    await expect(service.importTranslations("locale-hi", { originalname: "t.json", buffer: Buffer.from("{nope") })).rejects.toThrow();
    await expect(service.importTranslations("locale-hi", { originalname: "t.csv", buffer: Buffer.from('a,"b') })).rejects.toThrow();
    await expect(service.importTranslations("locale-hi", { originalname: "t.xlsx", buffer: Buffer.from("x") })).rejects.toThrow();
    await expect(makeService().service.importTranslations("nope", { originalname: "t.csv", buffer: Buffer.from("a,b,c") })).rejects.toThrow(/not found/i);
  });
});
