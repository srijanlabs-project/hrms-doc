import type { Locale, TranslationString } from "@prisma/client";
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
    ...overrides,
  } as unknown as LocalizationRepository;
  const requestContext = { tenantId: "tenant-1", correlationId: "corr-1" } as unknown as RequestContextService;
  return { service: new LocalizationService(repository, requestContext), repository };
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
