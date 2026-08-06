import { Injectable } from "@nestjs/common";
import type { CultureLibraryItem, Prisma } from "@prisma/client";
import { PrismaService } from "../../platform/prisma/prisma.service";

/** Data access only. Every method runs inside PrismaService.withTenant for RLS scoping. */
@Injectable()
export class CultureLibraryRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, data: Omit<Prisma.CultureLibraryItemUncheckedCreateInput, "tenantId">): Promise<CultureLibraryItem> {
    return this.prisma.withTenant(tenantId, (tx) => tx.cultureLibraryItem.create({ data: { ...data, tenantId } }));
  }

  findAll(tenantId: string): Promise<CultureLibraryItem[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.cultureLibraryItem.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }

  findByCategory(tenantId: string, category: string): Promise<CultureLibraryItem[]> {
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.cultureLibraryItem.findMany({ where: { tenantId, category }, orderBy: { createdAt: "desc" } }),
    );
  }

  delete(tenantId: string, id: string): Promise<CultureLibraryItem> {
    return this.prisma.withTenant(tenantId, (tx) => tx.cultureLibraryItem.delete({ where: { id } }));
  }
}
