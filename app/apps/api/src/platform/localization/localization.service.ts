import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../context/request-context.service";
import { AuthenticationAppError } from "../errors/errors";
import { LocalizationRepository } from "./localization.repository";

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

  async listLocales() {
    const tenantId = this.requireTenantId();
    return this.repository.findAllLocales(tenantId);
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
