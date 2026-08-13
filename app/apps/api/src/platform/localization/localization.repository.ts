import { Injectable } from "@nestjs/common";
import type { Locale, TranslationString } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class LocalizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  createLocale(tenantId: string, data: { code: string; name: string; isDefault?: boolean }): Promise<Locale> {
    return this.prisma.withTenant(tenantId, (tx) => tx.locale.create({ data: { ...data, tenantId } }));
  }

  findAllLocales(tenantId: string): Promise<Locale[]> {
    return this.prisma.withTenant(tenantId, (tx) => tx.locale.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }));
  }

  findLocaleById(tenantId: string, id: string): Promise<Locale | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.locale.findFirst({ where: { id, tenantId } }));
  }

  findDefaultLocale(tenantId: string): Promise<Locale | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.locale.findFirst({ where: { tenantId, isDefault: true } }));
  }

  findTranslation(tenantId: string, localeId: string, namespace: string, key: string): Promise<TranslationString | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.translationString.findFirst({ where: { tenantId, localeId, namespace, key } }),
    );
  }

  findTranslationsForLocale(tenantId: string, localeId: string, namespace?: string): Promise<TranslationString[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.translationString.findMany({ where: { tenantId, localeId, ...(namespace ? { namespace } : {}) }, orderBy: { key: "asc" } }),
    );
  }

  upsertTranslation(
    tenantId: string,
    localeId: string,
    namespace: string,
    key: string,
    value: string,
  ): Promise<TranslationString> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.translationString.upsert({
        where: { tenantId_localeId_namespace_key: { tenantId, localeId, namespace, key } },
        create: { tenantId, localeId, namespace, key, value },
        update: { value },
      }),
    );
  }
}
