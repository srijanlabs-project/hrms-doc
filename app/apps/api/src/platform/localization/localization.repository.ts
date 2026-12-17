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

  findTranslationById(tenantId: string, id: string): Promise<TranslationString | null> {
    return this.prisma.withTenant(tenantId, (tx) => tx.translationString.findFirst({ where: { id, tenantId } }));
  }

  async deleteTranslation(tenantId: string, id: string): Promise<void> {
    await this.prisma.withTenant(tenantId, (tx) => tx.translationString.deleteMany({ where: { id, tenantId } }));
  }

  /** (localeId, namespace, key) of every translated (non-empty) string in the tenant — input for per-locale totals and missing counts. */
  findTranslatedKeys(tenantId: string): Promise<{ localeId: string; namespace: string; key: string }[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.translationString.findMany({ where: { tenantId, NOT: { value: "" } }, select: { localeId: true, namespace: true, key: true } }),
    );
  }

  /** Applies many rows atomically (one transaction). Returns how many were new vs overwritten. */
  bulkUpsertTranslations(
    tenantId: string,
    localeId: string,
    rows: { namespace: string; key: string; value: string }[],
  ): Promise<{ created: number; updated: number }> {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.translationString.findMany({ where: { tenantId, localeId }, select: { namespace: true, key: true } });
      const known = new Set(existing.map((e) => `${e.namespace}\u0000${e.key}`));
      let created = 0;
      let updated = 0;
      for (const r of rows) {
        await tx.translationString.upsert({
          where: { tenantId_localeId_namespace_key: { tenantId, localeId, namespace: r.namespace, key: r.key } },
          create: { tenantId, localeId, namespace: r.namespace, key: r.key, value: r.value },
          update: { value: r.value },
        });
        if (known.has(`${r.namespace}\u0000${r.key}`)) updated++;
        else created++;
      }
      return { created, updated };
    });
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
