import { Injectable } from "@nestjs/common";
import type { Prisma, TenantBranding } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

const includeFiles = {
  logoFile: { select: { id: true, originalName: true } },
  faviconFile: { select: { id: true, originalName: true } },
} satisfies Prisma.TenantBrandingInclude;

export type TenantBrandingWithFiles = TenantBranding & {
  logoFile: { id: string; originalName: string } | null;
  faviconFile: { id: string; originalName: string } | null;
};

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class TenantBrandingRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(tenantId: string): Promise<TenantBrandingWithFiles | null> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.tenantBranding.findUnique({ where: { tenantId }, include: includeFiles }),
    );
  }

  upsert(
    tenantId: string,
    data: { logoFileId?: string; faviconFileId?: string; primaryColor?: string },
  ): Promise<TenantBrandingWithFiles> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.tenantBranding.upsert({
        where: { tenantId },
        create: { tenantId, ...data },
        update: data,
        include: includeFiles,
      }),
    );
  }
}
